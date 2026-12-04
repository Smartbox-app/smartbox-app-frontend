import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';

import {
  clearStoredPreferences,
  enableBiometric,
  markUnlocked,
  nativeAccessToken,
  resetBiometricGateForTests,
  shouldOfferBiometric,
  shouldPromptForBiometric,
  storeRefreshedSession,
  unlock,
} from 'src/services/biometric-session';

jest.mock('@capgo/capacitor-native-biometric', () => ({
  NativeBiometric: {
    verifyIdentity: jest.fn(),
    isCredentialsSaved: jest.fn(),
    getCredentials: jest.fn(),
    setCredentials: jest.fn(),
    deleteCredentials: jest.fn(),
    isAvailable: jest.fn(),
  },
}));

jest.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: jest.fn(() => true),
  },
}));

jest.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: jest.fn(),
    set: jest.fn(),
    remove: jest.fn(),
    clear: jest.fn(),
  },
}));

const verifyIdentity = NativeBiometric.verifyIdentity as jest.Mock;
const isCredentialsSaved = NativeBiometric.isCredentialsSaved as jest.Mock;
const setCredentials = NativeBiometric.setCredentials as jest.Mock;
const isNative = Capacitor.isNativePlatform as jest.Mock;
const getPref = Preferences.get as jest.Mock;
const setPref = Preferences.set as jest.Mock;
const clearPref = Preferences.clear as jest.Mock;

describe('biometric session gate', () => {
  beforeEach(() => {
    resetBiometricGateForTests();
    jest.clearAllMocks();
    isNative.mockReturnValue(true);
    isCredentialsSaved.mockResolvedValue({ isSaved: true });
    verifyIdentity.mockResolvedValue(undefined);
    getPref.mockImplementation(async ({ key }: { key: string }) => {
      if (key === 'biometric') return { value: '1' };
      if (key === 'smst_token') return { value: 'access' };
      return { value: null };
    });
  });

  it('prompts only when biometrics are on and a refresh token exists', () => {
    expect(shouldPromptForBiometric(true, true)).toBe(true);
    expect(shouldPromptForBiometric(true, false)).toBe(false);
    expect(shouldPromptForBiometric(false, true)).toBe(false);
    expect(
      shouldOfferBiometric({
        available: true,
        enabled: false,
        dismissed: false,
        hasRefreshToken: true,
      }),
    ).toBe(true);
    expect(
      shouldOfferBiometric({
        available: true,
        enabled: false,
        dismissed: true,
        hasRefreshToken: true,
      }),
    ).toBe(false);
  });

  it('asks once, then keeps the process unlocked', async () => {
    expect(await unlock()).toBe(true);
    expect(await nativeAccessToken()).toBe('access');
    expect(verifyIdentity).toHaveBeenCalledTimes(1);
  });

  it('keeps the session closed after a cancelled prompt', async () => {
    verifyIdentity.mockRejectedValue(new Error('cancel'));

    expect(await nativeAccessToken()).toBeNull();
    expect(await nativeAccessToken()).toBeNull();
    expect(verifyIdentity).toHaveBeenCalledTimes(1);
    expect(Preferences.remove).toHaveBeenCalledWith({ key: 'smst_token' });
  });

  it('opens the gate after a password login', async () => {
    verifyIdentity.mockRejectedValue(new Error('cancel'));
    expect(await unlock()).toBe(false);

    markUnlocked();

    expect(await nativeAccessToken()).toBe('access');
    expect(verifyIdentity).toHaveBeenCalledTimes(1);
  });

  it('skips the prompt when biometrics are off', async () => {
    getPref.mockResolvedValue({ value: null });

    expect(await unlock()).toBe(true);
    expect(verifyIdentity).not.toHaveBeenCalled();
  });

  it('remembers either answer and keeps it when other preferences are cleared', async () => {
    await enableBiometric();

    expect(setPref).toHaveBeenCalledWith({
      key: 'biometric_dismissed',
      value: '1',
    });
    expect(setPref).toHaveBeenCalledWith({ key: 'biometric', value: '1' });
    expect(Preferences.remove).not.toHaveBeenCalledWith({
      key: 'biometric_dismissed',
    });

    getPref.mockImplementation(async ({ key }: { key: string }) => {
      if (key === 'biometric' || key === 'biometric_dismissed') {
        return { value: '1' };
      }
      return { value: 'other' };
    });
    setPref.mockClear();

    await clearStoredPreferences();

    expect(clearPref).toHaveBeenCalled();
    expect(setPref).toHaveBeenCalledWith({ key: 'biometric', value: '1' });
    expect(setPref).toHaveBeenCalledWith({
      key: 'biometric_dismissed',
      value: '1',
    });
  });

  it('writes the rotated refresh token before the access token', async () => {
    const order: string[] = [];
    setCredentials.mockImplementation(async () => {
      order.push('refresh');
    });
    setPref.mockImplementation(async () => {
      order.push('access');
    });

    expect(
      await storeRefreshedSession({
        accessToken: 'next-access',
        refreshToken: 'next-refresh',
      }),
    ).toBe(true);
    expect(order).toEqual(['refresh', 'access']);
    expect(await storeRefreshedSession({ accessToken: 'only-access' })).toBe(
      false,
    );
  });
});
