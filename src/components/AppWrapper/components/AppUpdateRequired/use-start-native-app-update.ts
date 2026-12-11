import { useCallback, useState } from 'react';

import { useGetTenantQuery } from 'src/queries';

import { startNativeAppUpdate } from './start-native-app-update';

export const useStartNativeAppUpdate = (platform: 'android' | 'ios') => {
  const { data: tenant, isFetched } = useGetTenantQuery();
  const [busy, setBusy] = useState(false);
  const iosStoreUrl = tenant?.mobileAppIosLink;

  const startUpdate = useCallback(async () => {
    setBusy(true);
    try {
      await startNativeAppUpdate(platform, iosStoreUrl);
    } catch (error) {
      console.warn('Failed to start app update', error);
    } finally {
      setBusy(false);
    }
  }, [iosStoreUrl, platform]);

  return { busy, isFetched, startUpdate };
};
