import { normalizeUpdateLock, rentLockAllowsPath } from './update-lock';

describe('normalizeUpdateLock', () => {
  it('keeps the three lock modes', () => {
    expect(normalizeUpdateLock('full')).toBe('full');
    expect(normalizeUpdateLock('rents')).toBe('rents');
    expect(normalizeUpdateLock('info')).toBe('info');
  });

  it('treats a missing or unknown value as a full lock', () => {
    expect(normalizeUpdateLock(undefined)).toBe('full');
    expect(normalizeUpdateLock('nope')).toBe('full');
  });
});

describe('rentLockAllowsPath', () => {
  it('allows rent list, rent details, sign-in and payment return', () => {
    expect(rentLockAllowsPath('/user/main')).toBe(true);
    expect(rentLockAllowsPath('/user/single-rent/abc')).toBe(true);
    expect(rentLockAllowsPath('/login')).toBe(true);
    expect(rentLockAllowsPath('/payment/1')).toBe(true);
    expect(rentLockAllowsPath('/payment-success/')).toBe(true);
    expect(rentLockAllowsPath('/restore-pass/user/token')).toBe(true);
  });

  it('blocks the rest of the app', () => {
    expect(rentLockAllowsPath('/user/profile')).toBe(false);
    expect(rentLockAllowsPath('/user/order')).toBe(false);
    expect(rentLockAllowsPath('/welcome')).toBe(false);
    expect(rentLockAllowsPath('/register')).toBe(false);
  });
});
