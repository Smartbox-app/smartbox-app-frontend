import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import {
  useMutation,
  useQueryClient,
  type MutateOptions,
} from '@tanstack/react-query';
import i18next from 'i18next';
import { useDispatch } from 'react-redux';

import { notifications, order } from 'src/actions';
import { detectBrowserLanguage } from 'src/i18n/app-language';
import ApiService from 'src/services/api-service';
import { clearNativeAuth } from 'src/services/biometric-session';
import SessionService from 'src/services/session-service';

export const useLogoutMutation = () => {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const mutation = useMutation({
    mutationKey: ['login'],
    mutationFn: async (everywhere: boolean) => {
      const response = await ApiService.callFetch(
        'get',
        everywhere ? 'auth/logout-all' : 'auth/logout',
        null,
        null,
      );

      dispatch(
        notifications.successNotification(
          everywhere
            ? 'notification.logOutEverywhereSuccess'
            : 'notification.logOutSuccess',
        ),
      );
      queryClient.invalidateQueries({ queryKey: ['api-table'] });
      dispatch({ type: 'REFRESH_API_GRID' });
      dispatch(order.clearOrder());

      if (Capacitor.isNativePlatform()) {
        await clearNativeAuth();
        await Preferences.clear();
      }

      return response;
    },
    onSuccess: () => {
      SessionService.clearCurrentLanguage();
      queryClient.setQueryData(['my-details'], () => null);

      const browserLang = detectBrowserLanguage();
      const active = i18next.language?.toLowerCase().split('-')[0];
      if (active !== browserLang) {
        window.location.reload();
      }
    },
  });

  // React Query requires variables unless typed as void; keep logout() callable.
  const mutate = (
    everywhere: boolean = false,
    options?: MutateOptions<unknown, Error, boolean, unknown>,
  ) => mutation.mutate(everywhere, options);

  const mutateAsync = (
    everywhere: boolean = false,
    options?: MutateOptions<unknown, Error, boolean, unknown>,
  ) => mutation.mutateAsync(everywhere, options);

  return { ...mutation, mutate, mutateAsync };
};
