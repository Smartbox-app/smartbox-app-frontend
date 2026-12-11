import { createContext, useContext } from 'react';

import { AppUpdateLock } from 'smartbox-types';

export const NativeUpdateLockContext = createContext<AppUpdateLock | null>(
  null,
);

export const useNativeUpdateLock = () => useContext(NativeUpdateLockContext);

export const normalizeUpdateLock = (value?: string | null): AppUpdateLock =>
  value === 'rents' || value === 'info' || value === 'full' ? value : 'full';

const RENT_LOCK_PREFIXES = [
  '/login',
  '/restore-pass',
  '/email-confirmation',
  '/activate-account',
  '/user-activation',
  '/resend-activation-link',
  '/join-from-invitation',
];

export const rentLockAllowsPath = (pathname: string) => {
  if (
    pathname === '/' ||
    pathname === '/inactive' ||
    pathname === '/user' ||
    pathname === '/user/main' ||
    /^\/user\/single-rent\/[^/]+$/.test(pathname) ||
    pathname.startsWith('/payment')
  ) {
    return true;
  }

  return RENT_LOCK_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
};
