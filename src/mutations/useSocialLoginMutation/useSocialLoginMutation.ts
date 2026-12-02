import { Capacitor } from '@capacitor/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { SocialLoginDto } from 'src/dto/SocialLoginDto';
import ApiService from 'src/services/api-service';
import { storeNativeSession } from 'src/services/biometric-session';

type SocialLoginPayload = {
  accessToken?: string;
  refreshToken?: string;
};

export const useSocialLoginMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['social-login'],
    mutationFn: async (dto: SocialLoginDto) => {
      const session = Capacitor.isNativePlatform()
        ? 'source=mobile&session=refresh'
        : 'session=refresh';
      const response = await ApiService.callFetch<SocialLoginPayload>(
        'post',
        `auth/social-login?${session}`,
        null,
        null,
        dto,
      );

      if (Capacitor.isNativePlatform()) {
        await storeNativeSession(response);
      }

      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['my-details'],
      });
    },
  });
};
