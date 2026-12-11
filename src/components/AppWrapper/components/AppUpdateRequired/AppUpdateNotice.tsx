import styled from 'styled-components';

import { __ } from 'src/helpers/i18n';
import { getColorForBackground } from 'src/utils/color';

import { useStartNativeAppUpdate } from './use-start-native-app-update';

const Bar = styled('button')`
  padding: ${(props) => props.theme.spacing * 4}px;
  padding-top: calc(
    ${(props) => props.theme.spacing * 4}px + env(safe-area-inset-top)
  );
  background-color: ${(props) => props.theme.colors.primary};
  color: ${(props) => getColorForBackground(props.theme.colors.primary)};
  font-family: inherit;
  font-size: 12px;
  line-height: normal;
  text-align: left;
  border: none;
  display: flex;
  align-items: center;
  gap: ${(props) => props.theme.spacing * 2}px;
  width: 100%;
  cursor: pointer;

  &:disabled {
    opacity: 1;
  }
`;

const Icon = styled('svg')`
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  fill: currentColor;
`;

export const AppUpdateNotice = ({
  platform,
}: {
  platform: 'android' | 'ios';
}) => {
  const { busy, startUpdate } = useStartNativeAppUpdate(platform);

  return (
    <Bar disabled={busy} onClick={() => void startUpdate()} type="button">
      <Icon aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 3a1 1 0 0 1 1 1v9.59l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L11 13.59V4a1 1 0 0 1 1-1zm-7 16a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1z" />
      </Icon>
      <span>
        {platform === 'android'
          ? __('mobileConfig.androidNewVersion')
          : __('mobileConfig.iosNewVersion')}{' '}
        <strong>{__('mobileConfig.clickToUpdate')}</strong>
      </span>
    </Bar>
  );
};
