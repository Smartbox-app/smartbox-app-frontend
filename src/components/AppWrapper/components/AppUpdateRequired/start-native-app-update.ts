import { Browser } from '@capacitor/browser';
import {
  AppUpdate,
  AppUpdateAvailability,
  AppUpdateResultCode,
} from '@capawesome/capacitor-app-update';

const appleAppId = (storeUrl?: string | null) => storeUrl?.match(/id(\d+)/)?.[1];

export const startNativeAppUpdate = async (
  platform: 'android' | 'ios',
  iosStoreUrl?: string | null,
) => {
  if (platform === 'android') {
    try {
      const info = await AppUpdate.getAppUpdateInfo();
      const resumable =
        info.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE ||
        info.updateAvailability === AppUpdateAvailability.UPDATE_IN_PROGRESS;

      if (resumable && info.immediateUpdateAllowed) {
        const result = await AppUpdate.performImmediateUpdate();
        if (
          result.code === AppUpdateResultCode.OK ||
          result.code === AppUpdateResultCode.CANCELED
        ) {
          return;
        }
      }
    } catch (error) {
      console.warn('In-app update failed', error);
    }

    await AppUpdate.openAppStore();
    return;
  }

  const appId = appleAppId(iosStoreUrl);
  if (appId) {
    await AppUpdate.openAppStore({ appId });
    return;
  }

  if (iosStoreUrl) {
    await Browser.open({ url: iosStoreUrl });
  }
};
