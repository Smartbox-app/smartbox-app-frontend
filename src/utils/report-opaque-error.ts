import * as Sentry from '@sentry/react';

import { ApiErrorCode, UserRes } from 'smartbox-types';
import { queryClient } from 'src/query-client';
import { getCachedTenant } from 'src/queries/useGetTenantQuery/tenant-query';
import { getMobileBuildId } from 'src/utils/mobile-build-id';

// ponytail: 8k / depth 6 clip. Raise if a Sentry event is missing the failing field.
const MAX_TEXT = 8000;
const MAX_DEPTH = 6;
const SECRET_KEY =
  /password|token|authorization|secret|cookie|passcode|cvv|^pin$/i;

export const isOpaqueApiErrorCode = (code: unknown) =>
  code == null || code === '' || String(code) === String(ApiErrorCode.OtherError);

export const opaqueRequestKey = (url: string) =>
  url
    .split('?')[0]
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+/gi,
      ':id',
    );

const redactUrl = (url: string) =>
  url.replace(
    /([?&][^=]*?(?:password|token|authorization|secret|cookie|passcode|cvv|pin)=)[^&]*/gi,
    '$1[redacted]',
  );

export const redactForReport = (value: unknown, depth = 0): unknown => {
  if (depth > MAX_DEPTH) return '[max depth]';
  if (typeof value === 'string') {
    return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) {
    return value;
  }
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => redactForReport(item, depth + 1));
  }
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        SECRET_KEY.test(key) ? '[redacted]' : redactForReport(item, depth + 1),
      ]),
    );
  }
  return String(value);
};

const sessionContext = () => {
  try {
    const me = queryClient.getQueryData<UserRes>(['my-details']);
    return {
      page: window.location.href,
      online: navigator.onLine,
      userId: me?.id,
      email: me?.email,
      role: me?.role,
      tenant: getCachedTenant()?.identifier,
      mobileBuildId: getMobileBuildId(),
    };
  } catch {
    return {};
  }
};

type SentryLike = {
  getClient: () => unknown;
  captureException: typeof Sentry.captureException;
};

export const reportOpaqueError = (
  input: {
    reason: string;
    error?: unknown;
    fingerprint?: string[];
    extra?: Record<string, unknown>;
  },
  sentry: SentryLike = Sentry,
) => {
  if (!sentry.getClient()) return;
  try {
    const extra = redactForReport(input.extra) as
      | Record<string, unknown>
      | undefined;
    if (extra && typeof extra.url === 'string') extra.url = redactUrl(extra.url);
    const error =
      input.error instanceof Error
        ? input.error
        : new Error(
            [input.reason, extra?.method, extra?.url]
              .filter((part) => part != null && part !== '')
              .join(' '),
          );
    sentry.captureException(error, {
      level: 'error',
      tags: {
        opaque: 'true',
        reason: input.reason,
        ...(extra?.method != null ? { method: String(extra.method) } : {}),
        ...(extra?.status != null ? { status: String(extra.status) } : {}),
      },
      fingerprint: input.fingerprint,
      extra: {
        ...sessionContext(),
        ...(input.error instanceof Error
          ? {}
          : { thrown: redactForReport(input.error) }),
        ...extra,
      },
    });
  } catch {
    // A failed report must not hide the original error.
  }
};
