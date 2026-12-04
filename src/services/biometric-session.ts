import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';

import { __ } from 'src/helpers/i18n';
import { history } from 'src/history';
import { queryClient } from 'src/query-client';
import { withAttributionSearch } from 'src/utils/attribution-params';

const SERVER = 'smartbox';
const ENABLED = 'biometric';
const DISMISSED = 'biometric_dismissed';
export const ACCESS_TOKEN_KEY = 'smst_token';

// ponytail: verifyIdentity is separate from the keychain read, so a caller that
// skips the gate can still read the refresh token. Use AccessControl.BIOMETRY_ANY
// on setCredentials if the secret must be unreadable without a sensor check.
let gate: Promise<boolean> | null = null;

export const shouldPromptForBiometric = (
  enabled: boolean,
  hasRefreshToken: boolean,
) => enabled && hasRefreshToken;

export const shouldOfferBiometric = (state: {
  available: boolean;
  enabled: boolean;
  dismissed: boolean;
  hasRefreshToken: boolean;
}) =>
  state.available &&
  state.hasRefreshToken &&
  !state.enabled &&
  !state.dismissed;

const promptCopy = () => ({
  reason: __('application.biometricReason'),
  title: __('application.biometricOfferTitle'),
  negativeButtonText: __('application.cancel'),
});

const flag = async (key: string) => {
  const stored = await Preferences.get({ key });
  return stored.value === '1';
};

export const hasRefreshToken = async () => {
  try {
    const saved = await NativeBiometric.isCredentialsSaved({ server: SERVER });
    return saved.isSaved;
  } catch {
    return false;
  }
};

export const readRefreshToken = async () => {
  try {
    const credentials = await NativeBiometric.getCredentials({ server: SERVER });
    return credentials.password || null;
  } catch {
    return null;
  }
};

export const saveRefreshToken = (token: string) =>
  NativeBiometric.setCredentials({
    server: SERVER,
    username: 'refresh',
    password: token,
  });

export const clearNativeAuth = async () => {
  gate = null;
  try {
    await NativeBiometric.deleteCredentials({ server: SERVER });
  } catch {
    // Nothing stored.
  }
};

const lockAfterBiometricCancel = async () => {
  gate = Promise.resolve(false);
  await Preferences.remove({ key: ACCESS_TOKEN_KEY });
  queryClient.setQueryData(['my-details'], null);
  if (!history.location.pathname.startsWith('/login')) {
    history.replace(withAttributionSearch('/login'));
  }
};

const runUnlock = async () => {
  if (!Capacitor.isNativePlatform()) return true;
  if (!(await flag(ENABLED))) return true;
  if (!(await hasRefreshToken())) return true;
  try {
    await NativeBiometric.verifyIdentity(promptCopy());
    return true;
  } catch {
    await lockAfterBiometricCancel();
    return false;
  }
};

export const unlock = () => {
  if (!Capacitor.isNativePlatform()) return Promise.resolve(true);
  if (!gate) gate = runUnlock();
  return gate;
};

export const markUnlocked = () => {
  gate = Promise.resolve(true);
};

export const retryUnlock = () => {
  gate = null;
  return unlock();
};

export const nativeAccessToken = async () => {
  if (!Capacitor.isNativePlatform()) return null;
  if (!(await unlock())) return null;
  const token = await Preferences.get({ key: ACCESS_TOKEN_KEY });
  return token.value;
};

export const storeNativeSession = async (payload?: {
  accessToken?: string;
  refreshToken?: string;
}) => {
  if (!Capacitor.isNativePlatform() || !payload?.accessToken) return;
  if (payload.refreshToken) await saveRefreshToken(payload.refreshToken);
  await Preferences.set({
    key: ACCESS_TOKEN_KEY,
    value: payload.accessToken,
  });
  markUnlocked();
};

export const storeRefreshedSession = async (payload?: {
  accessToken?: string;
  refreshToken?: string;
}) => {
  if (!payload?.accessToken || !payload.refreshToken) return false;
  await saveRefreshToken(payload.refreshToken);
  await Preferences.set({
    key: ACCESS_TOKEN_KEY,
    value: payload.accessToken,
  });
  return true;
};

export const isBiometricAvailable = async () => {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const result = await NativeBiometric.isAvailable({ useFallback: false });
    return result.isAvailable;
  } catch {
    return false;
  }
};

export const canRetryBiometric = async () => {
  if (!(await isBiometricAvailable())) return false;
  return shouldPromptForBiometric(await flag(ENABLED), await hasRefreshToken());
};

export const offerBiometric = async () => {
  if (!(await isBiometricAvailable())) return false;
  return shouldOfferBiometric({
    available: true,
    enabled: await flag(ENABLED),
    dismissed: await flag(DISMISSED),
    hasRefreshToken: await hasRefreshToken(),
  });
};

const rememberBiometricChoice = () =>
  Preferences.set({ key: DISMISSED, value: '1' });

export const enableBiometric = async () => {
  await rememberBiometricChoice();
  try {
    await NativeBiometric.verifyIdentity(promptCopy());
  } catch {
    await lockAfterBiometricCancel();
    return false;
  }
  await Preferences.set({ key: ENABLED, value: '1' });
  return true;
};

export const disableBiometric = () => Preferences.remove({ key: ENABLED });

export const dismissBiometricOffer = rememberBiometricChoice;

export const clearStoredPreferences = async () => {
  const [enabled, dismissed] = await Promise.all([
    Preferences.get({ key: ENABLED }),
    Preferences.get({ key: DISMISSED }),
  ]);
  await Preferences.clear();
  if (enabled.value === '1') {
    await Preferences.set({ key: ENABLED, value: '1' });
  }
  if (dismissed.value === '1') {
    await Preferences.set({ key: DISMISSED, value: '1' });
  }
};

export const biometricToggle = async (): Promise<'hidden' | 'on' | 'off'> => {
  if (!(await isBiometricAvailable())) return 'hidden';
  if (!(await hasRefreshToken())) return 'hidden';
  return (await flag(ENABLED)) ? 'on' : 'off';
};

export const resetBiometricGateForTests = () => {
  gate = null;
};
