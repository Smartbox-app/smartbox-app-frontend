import { useDispatch } from 'react-redux';

import { hideModal } from 'src/actions/modal';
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
    if (!(await enableBiometric())) return;
    dispatch(hideModal());
  };

  const later = async () => {
    await dismissBiometricOffer();
    dispatch(hideModal());
  };

  return (
    <>
      <Modal.Header title={__('application.biometricOfferTitle')} />
      <Modal.Content>
        <Typography>{__('application.biometricOfferBody')}</Typography>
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
            click={() => void later()}
          />
        </ButtonsContainer>
      </Modal.Actions>
    </>
  );
};
