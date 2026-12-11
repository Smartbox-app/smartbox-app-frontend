import { useEffect, useRef } from 'react';
import styled from 'styled-components';

import { Logo } from 'src/components/Branded';
import { Button, Typography } from 'src/components/ui';
import { __ } from 'src/helpers/i18n';

import { useStartNativeAppUpdate } from './use-start-native-app-update';

const Screen = styled('div')(({ theme }) => ({
  alignItems: 'center',
  backgroundColor: theme.colors.background.primary,
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
  height: '100vh',
  justifyContent: 'center',
  padding: 24,
  textAlign: 'center',
  width: '100vw',
}));

const Title = styled(Typography)({
  fontSize: '2rem',
  fontWeight: 700,
});

const Description = styled(Typography)({
  fontSize: '1.2rem',
  maxWidth: 420,
});

export type AppUpdateRequiredProps = {
  platform: 'android' | 'ios';
};

export const AppUpdateRequired = ({ platform }: AppUpdateRequiredProps) => {
  const { busy, isFetched, startUpdate } = useStartNativeAppUpdate(platform);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    if (platform === 'ios' && !isFetched) return;

    startedRef.current = true;
    void startUpdate();
  }, [isFetched, platform, startUpdate]);

  return (
    <Screen>
      <Logo />
      <Title>{__('mobileConfig.newVersion')}</Title>
      <Description>{__('mobileConfig.updateRequired')}</Description>
      <Button
        disabled={busy}
        onClick={() => void startUpdate()}
        size="large"
        text="mobileConfig.update"
      />
    </Screen>
  );
};
