import { Capacitor } from '@capacitor/core';
import { Geolocation, PermissionStatus } from '@capacitor/geolocation';
import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import styled from 'styled-components';

import { Coordinate, RentGate } from 'smartbox-types';
import { modal } from 'src/actions';
import { Button, Spinner } from 'src/components/Branded';
import { OpenGateByForceModal } from 'src/components/Common/OpenGateByForceModal';
import { ButtonsContainer } from 'src/components/Layout';
import { Card } from 'src/components/ui';
import { __ } from 'src/helpers/i18n';
import { useOpenGateMutation } from 'src/mutations';
import { useGetMyDetailsQuery } from 'src/queries';
import { isUser } from 'src/utils/role-check';

import { KsmGateButton } from '../Action/KsmGateButton';

interface Props {
  gate: RentGate;
  showKsmGateOpenV2?: boolean;
  disabled?: boolean;
}

const StyledGateContainer = styled(Card)(({ theme }) => ({
  cursor: 'default',
  alignItems: 'stretch',
  justifyContent: 'flex-start',
  minHeight: 0,
  height: 'auto',
  flex: 'none',
  textAlign: 'left',
  border: `1px solid ${theme.colors.border.primary}`,
  borderLeft: `4px solid ${theme.colors.primary}`,
}));

const GateLayout = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: theme.spacing * 3,
  width: '100%',
  '@media (min-width: 768px)': {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
}));

const GateCopy = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing * 2,
  minWidth: 0,
}));

const GateTitle = styled('h4')(({ theme }) => ({
  margin: 0,
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing * 2,
  fontWeight: 700,
  color: theme.colors.text.primary,
}));

const StyledGateDescription = styled('p')(({ theme }) => ({
  margin: 0,
  display: 'flex',
  alignItems: 'center',
  color: theme.colors.text.secondary,
  '.gate-info-icon': {
    marginRight: theme.spacing * 2,
  },
}));

const Gate = ({ gate, disabled = false }: Props) => {
  const dispatch = useDispatch();
  const { data: user } = useGetMyDetailsQuery();
  const { mutate: openGate } = useOpenGateMutation();
  const [loading, setLoading] = useState(false);

  const handleError = () => {
    dispatch(
      modal.showModal(
        <OpenGateByForceModal
          cantRead
          gateId={gate.id}
          latlon={{ lat: '0', lon: '0' }}
        />,
      ),
    );
    setLoading(false);
  };

  const ensurePermission = async (): Promise<boolean> => {
    if (!Capacitor.isNativePlatform()) return true;

    const status: PermissionStatus = await Geolocation.checkPermissions();
    if (status.location === 'granted') return true;

    const request = await Geolocation.requestPermissions();
    return request.location === 'granted';
  };

  const getCurrentLocation = async (): Promise<Coordinate> => {
    if (Capacitor.isNativePlatform()) {
      const hasPermission = await ensurePermission();
      if (!hasPermission) throw new Error('permission_denied');

      const position = await Geolocation.getCurrentPosition();
      return {
        lat: position.coords.latitude.toString(),
        lon: position.coords.longitude.toString(),
      };
    } else if (navigator.geolocation) {
      return new Promise<Coordinate>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            resolve({
              lat: pos.coords.latitude.toString(),
              lon: pos.coords.longitude.toString(),
            }),
          reject,
        );
      });
    }

    throw new Error('not_supported');
  };

  const tryToOpenGateByLocation = async () => {
    try {
      const location = await getCurrentLocation();
      openGate({ gateId: gate.id, geo: location, mode: 'default' });
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'not_supported') {
        dispatch(
          modal.showModal(
            <OpenGateByForceModal
              notSupported
              gateId={gate.id}
              latlon={{ lat: '0', lon: '0' }}
            />,
          ),
        );
      } else if (
        error instanceof Error &&
        error.message === 'permission_denied'
      ) {
        dispatch(
          modal.showModal(
            <OpenGateByForceModal
              cantRead
              gateId={gate.id}
              latlon={{ lat: '0', lon: '0' }}
            />,
          ),
        );
      } else {
        handleError();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClick = () => {
    if (disabled || !gate.controlled) return;

    setLoading(true);
    if (!isUser(user!.role)) {
      openGate({ gateId: gate.id, mode: 'staff' });
      setLoading(false);
    } else {
      tryToOpenGateByLocation();
    }
  };

  const getButtonText = () => {
    return isUser(user!.role)
      ? 'application.openGate'
      : 'application.openGateStuff';
  };

  const gateButton = (
    <StyledGateContainer>
      {loading && <Spinner overlay halfTransparent />}
      <GateLayout>
        <GateCopy>
          <GateTitle>
            <span className="fa fa-sign-in" />
            {gate.name}
          </GateTitle>
          {gate.description && (
            <StyledGateDescription>
              <span className="fa fa-info-circle gate-info-icon" />
              {gate.description}
            </StyledGateDescription>
          )}
          {gate.controlled && gate.passcode ? (
            <p>
              <span className="fa fa-lock" /> {__('application.passcodeGate')}:{' '}
              <strong>{gate.passcode}</strong>
            </p>
          ) : null}
        </GateCopy>
        {gate.controlled && (
          <ButtonsContainer left>
            {gate.version === 2 ? (
              <KsmGateButton
                gate={gate}
                layout="detail"
                buttonText={getButtonText()}
                disabled={disabled}
              />
            ) : (
              <Button
                text={getButtonText()}
                type="button"
                success
                disabled={disabled || loading}
                click={handleClick}
              />
            )}
          </ButtonsContainer>
        )}
      </GateLayout>
    </StyledGateContainer>
  );

  if (!isUser(user!.role)) {
    return <div className="open-gate-wrapper">{gateButton}</div>;
  }
  return (
    <div className="open-gate-wrapper">
      <div className="animation-wrapper">{gateButton}</div>
    </div>
  );
};

export default Gate;
