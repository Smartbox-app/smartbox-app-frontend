import { useDispatch } from 'react-redux';

import { hideModal } from 'src/actions/modal';
import { successNotification } from 'src/actions/notifications';
import { Button } from 'src/components/Branded';
import { ButtonsContainer } from 'src/components/Layout';
import { Modal, Typography } from 'src/components/ui';
import { __ } from 'src/helpers/i18n';
import {
  dismissBiometricOffer,
  enableBiometric,
} from 'src/services/biometric-session';

export const BiometricOfferModal = () => {
  const dispatch = useDispatch();

  const enable = async () => {
    const enabled = await enableBiometric();
    dispatch(hideModal());
    if (enabled) {
      dispatch(successNotification('notification.biometricEnabled'));
    }
  };

  const later = async () => {
    await dismissBiometricOffer();
    dispatch(hideModal());
    dispatch(successNotification('notification.biometricNotNow'));
  };

  return (
    <>
      <Modal.Header title={__('application.biometricOfferTitle')} />
      <Modal.Content>
        <Typography>{__('application.biometricOfferBody')}</Typography>
        <Typography>{__('application.biometricOfferAccount')}</Typography>
      </Modal.Content>
      <Modal.Actions>
        <ButtonsContainer>
          <Button
            text="application.biometricEnableAction"
            primary
            click={() => void enable()}
          />
          <Button
            text="application.biometricNotNow"
            secondary
            click={() => void later()}
          />
        </ButtonsContainer>
      </Modal.Actions>
    </>
  );
};
