import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { Preferences } from '@capacitor/preferences';
import { SocialLogin } from '@capgo/capacitor-social-login';
import i18next from 'i18next';
import React, { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useLocation } from 'react-router';
import styled from 'styled-components';

import { UserRole } from 'smartbox-types';

import { order } from 'src/actions';
import { clearUserSession } from 'src/actions/auth';
import { showModal } from 'src/actions/modal';

import { Spinner } from 'src/components/Branded';
import { history } from 'src/history';
import { useTenant } from 'src/hooks/useTenant';
import { useTracking } from 'src/hooks/useTracking';
import { currentAppLanguage, isAppLanguage } from 'src/i18n/app-language';
import { useLogoutMutation } from 'src/mutations/useLogoutMutation';
import { useUpdateMyLangMutation } from 'src/mutations/useUpdateMyLangMutation';
import { useGetVersionQuery, useGetMyDetailsQuery } from 'src/queries';
import { queryClient } from 'src/query-client';
import {
  clearNativeAuth,
  clearStoredPreferences,
  offerBiometric,
} from 'src/services/biometric-session';
import SessionService from 'src/services/session-service';
import { withAttributionSearch } from 'src/utils/attribution-params';
import { reloadForNewVersion } from 'src/utils/reload-without-service-worker';
import { scrollTop } from 'src/utils/scroll-top';

import { AppMaintenanceModal } from './components/AppMaintenanceModal';
import { AppUpdateNotice } from './components/AppUpdateRequired/AppUpdateNotice';
import { AppUpdateRequired } from './components/AppUpdateRequired';
import { BiometricOfferModal } from './components/BiometricOfferModal';
import {
  NativeUpdateLockContext,
  normalizeUpdateLock,
  rentLockAllowsPath,
} from './update-lock';

interface Props {
  children: React.ReactNode;
}

const SpinnerContainer = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
`;

const INACTIVE_PATH = '/inactive';

const AppWrapper = ({ children }: Props) => {
  const dispatch = useDispatch();
  const { data: user, isLoading } = useGetMyDetailsQuery();
  const { mutate: logout } = useLogoutMutation();
  const { mutate: updateMyLang } = useUpdateMyLangMutation();
  const nullLangSavedRef = useRef(false);
  const { data: config, isFetched: configFetched } = useGetVersionQuery();
  const location = useLocation();
  const { tenant } = useTenant();
  useTracking({ initialize: true });
  const versionReloadTriggeredRef = useRef(false);
  const biometricOfferRef = useRef(false);
  const [nativeApp, setNativeApp] = useState<{
    platform: 'android' | 'ios';
    version: string;
  } | null>(null);
  const [nativeChecked, setNativeChecked] = useState(
    !Capacitor.isNativePlatform(),
  );

  const handleWebVersion = (newConfig: { versions: string[] }) => {
    const latestVersion = newConfig?.versions?.[0];
    if (!latestVersion) return;

    const currentVersion = localStorage.getItem('v');
    if (currentVersion === latestVersion) return;
    if (versionReloadTriggeredRef.current) return;

    versionReloadTriggeredRef.current = true;
    localStorage.setItem('v', latestVersion);
    reloadForNewVersion();
  };

  const handleConfig = async (newConfig: {
    versions: string[];
    isMaintenance: boolean;
  }) => {
    if (!newConfig) return;
    if (newConfig.isMaintenance) {
      dispatch(showModal(<AppMaintenanceModal />, false, true));
      return;
    }

    if (!Capacitor.isNativePlatform()) {
      handleWebVersion(newConfig);
    }
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    void (async () => {
      try {
        const [{ platform }, { version }] = await Promise.all([
          Device.getInfo(),
          App.getInfo(),
        ]);
        if (cancelled) return;
        if (platform === 'android' || platform === 'ios') {
          setNativeApp({ platform, version });
        }
      } catch (error) {
        console.warn('Failed to read native app version', error);
      } finally {
        if (!cancelled) setNativeChecked(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!config) return;
    handleConfig(config);
  }, [config?.versions?.[0], config?.isMaintenance]);

  const updateLock = normalizeUpdateLock(config?.updateLock);
  const outdated =
    !!nativeApp &&
    !!config &&
    !config.isMaintenance &&
    config.versions.length > 0 &&
    !config.versions.includes(nativeApp.version);

  useEffect(() => {
    if (!outdated || updateLock !== 'rents' || isLoading) return;
    if (rentLockAllowsPath(location.pathname)) return;

    history.replace(
      withAttributionSearch(
        user?.role === UserRole.user ? '/user/main' : '/login',
      ),
    );
  }, [isLoading, location.pathname, outdated, updateLock, user?.role]);

  const verifyNativeToken = async () => {
    const token = await Preferences.get({ key: 'smst_token' });
    if (!token) {
      logout();
    }
  };

  useEffect(() => {
    if (!user || biometricOfferRef.current || !Capacitor.isNativePlatform()) {
      return;
    }
    let cancelled = false;
    void offerBiometric().then((offer) => {
      if (!offer || cancelled || biometricOfferRef.current) return;
      biometricOfferRef.current = true;
      dispatch(showModal(<BiometricOfferModal />, false));
    });
    return () => {
      cancelled = true;
    };
  }, [user, dispatch]);

  useEffect(() => {
    if (user && user.tenantId && tenant) {
      if (user.tenantId !== tenant.id) {
        logout();
      }
    }

    if (Capacitor.isNativePlatform()) {
      verifyNativeToken();
    }
  }, [user, tenant]);

  const initGoogleAuth = async () => {
    try {
      await SocialLogin.initialize({
        google: {
          webClientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID, // Required for Android and Web
          iOSClientId: import.meta.env[
            `VITE_GOOGLE_IOS_${tenant?.identifier.toUpperCase()}_CLIENT_ID`
          ], // Required for iOS
          iOSServerClientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID, // Required for iOS offline mode and server authorization (same as webClientId)
          mode: 'online', // 'online' or 'offline'
        },
        facebook: {
          appId: import.meta.env.VITE_META_CLIENT_ID,
          clientToken: import.meta.env.VITE_META_CLIENT_TOKEN,
        },
      });
    } catch (e) {
      console.error('INIT ERROR', e);
    }
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    initGoogleAuth();
  }, []);

  useEffect(() => {
    scrollTop();
  }, [location.pathname]);

  useEffect(() => {
    if (user && user.lang == null) {
      if (nullLangSavedRef.current) return;
      nullLangSavedRef.current = true;
      updateMyLang(currentAppLanguage(), {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['my-details'] });
        },
      });
      return;
    }

    if (!isAppLanguage(user?.lang)) return;

    if (SessionService.getCurrentLanguage() !== user.lang) {
      SessionService.setCurrentLanguage(user.lang);
    }

    const active = i18next.language?.toLowerCase().split('-')[0];
    if (active !== user.lang) {
      window.location.reload();
    }
  }, [user, updateMyLang]);

  useEffect(() => {
    if (!tenant) return;

    const onInactivePath = location.pathname === INACTIVE_PATH;

    if (onInactivePath && !!tenant.active) {
      history.replace(withAttributionSearch('/login'));
    }

    if (onInactivePath && !tenant.active) return;

    if (tenant.active === false) {
      queryClient.setQueryData(['my-details'], null);
      dispatch(clearUserSession());
      dispatch(order.clearOrder());

      if (Capacitor.isNativePlatform()) {
        void clearNativeAuth();
        void clearStoredPreferences();
      }

      history.replace(INACTIVE_PATH);

      return;
    }
  }, [tenant?.active, tenant?.id, dispatch, location.pathname]);

  if (
    (Capacitor.isNativePlatform() && (!configFetched || !nativeChecked)) ||
    (!config && isLoading)
  )
    return (
      <SpinnerContainer>
        <Spinner />
      </SpinnerContainer>
    );

  if (outdated && updateLock === 'full' && nativeApp) {
    return <AppUpdateRequired platform={nativeApp.platform} />;
  }

  if (isLoading || (user && user.tenantId && (!tenant || !tenant.id)))
    return null;

  const shownLock = outdated && updateLock !== 'full' ? updateLock : null;

  return (
    <NativeUpdateLockContext.Provider value={shownLock}>
      {shownLock && nativeApp ? (
        <AppUpdateNotice platform={nativeApp.platform} />
      ) : null}
      {children}
    </NativeUpdateLockContext.Provider>
  );
};

export { AppWrapper };
