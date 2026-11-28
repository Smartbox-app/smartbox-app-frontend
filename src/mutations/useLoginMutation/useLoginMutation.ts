import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import * as Sentry from '@sentry/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ApiErrorCode } from 'smartbox-types';
import { LoginDto } from 'src/dto/LoginDto';
import ApiService from 'src/services/api-service';

type LoginPayload = {
  accessToken?: string;
};

const reportLoginFailure = (email: string, reason: string) => {
  if (!Sentry.getClient()) return;
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  Sentry.captureMessage(reason, {
    level: 'warning',
    tags: { login: 'failed', standalone: String(standalone) },
    extra: { email },
  });
};

export class LoginMutationError extends Error {
  constructor(
    public readonly errorCode: ApiErrorCode,
    public readonly payload?: unknown,
  ) {
    super(String(errorCode));
    this.name = 'LoginMutationError';
  }
}

export const useLoginMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['login'],
    mutationFn: async (dto: LoginDto) => {
      // Native omits session=refresh until it can store the refresh token.
      // Remove the flag once every supported app can refresh.
      const loginQuery = Capacitor.isNativePlatform()
        ? 'source=mobile'
        : 'session=refresh';
      try {
        const response = await new Promise<LoginPayload | undefined>(
          (resolve, reject) => {
            ApiService.callFetch<LoginPayload>(
              'post',
              `auth/login?${loginQuery}`,
              (payload: LoginPayload) => resolve(payload),
              (data) =>
                reject(
                  new LoginMutationError(
                    data.error_code as unknown as ApiErrorCode,
                    data.payload,
                  ),
                ),
              dto,
              undefined,
              true,
            );
          },
        );

        if (!response) {
          reportLoginFailure(dto.email, 'login returned no session');
          return response;
        }

        if (!Capacitor.isNativePlatform()) {
          const me = await ApiService.callFetch('get', 'user/me');
          if (!me) {
            reportLoginFailure(
              dto.email,
              'login accepted but the session cookie was not sent',
            );
          }
        }

        if (response.accessToken && Capacitor.isNativePlatform()) {
          await Preferences.set({
            key: 'smst_token',
            value: response.accessToken,
          });
        }

        return response;
      } catch (error) {
        if (
          error instanceof LoginMutationError &&
          error.errorCode !== ApiErrorCode.InvalidLoginData &&
          error.errorCode !== ApiErrorCode.FirstActiveUser
        ) {
          reportLoginFailure(dto.email, `login rejected: ${error.errorCode}`);
        }
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['my-details'],
      });
    },
  });
};
