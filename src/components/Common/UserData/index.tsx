import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';

import { UserRole } from 'smartbox-types';
import { showModal } from 'src/actions/modal';
import { successNotification } from 'src/actions/notifications';
import { Button } from 'src/components/Branded';
import { Row } from 'src/components/Common';
import {
  ButtonsContainer,
  Section,
  SectionHeader,
} from 'src/components/Layout';
import { useLogoutMutation } from 'src/mutations';
import { useGetMyDetailsQuery } from 'src/queries';
import {
  biometricToggle,
  disableBiometric,
  enableBiometric,
} from 'src/services/biometric-session';

import { DeleteAccountConfirmation } from '../../../views/DashboardCommon/Profile/Detail/DeleteAccountConfirmation/DeleteAccountConfirmation';
import UpdatePass from '../../../views/DashboardCommon/Profile/Detail/UpdatePass';

const UserData = () => {
  const { data: user } = useGetMyDetailsQuery();
  const dispatch = useDispatch();
  const { mutate: logoutEverywhere } = useLogoutMutation();
  const [biometric, setBiometric] = useState<'hidden' | 'on' | 'off'>('hidden');

  useEffect(() => {
    void biometricToggle().then(setBiometric);
  }, []);

  const onBiometric = async () => {
    if (biometric === 'on') {
      await disableBiometric();
      setBiometric('off');
      dispatch(successNotification('notification.biometricDisabled'));
      return;
    }
    if (await enableBiometric()) {
      setBiometric('on');
      dispatch(successNotification('notification.biometricEnabled'));
    }
  };

  if (!user) return null;
  const { role } = user;
  return (
    <>
      <Section highlight>
        <SectionHeader title="application.userData" />
        <Row label="application.firstName" content={user.firstName} />
        <Row label="application.lastName" content={user.lastName} />
        <Row label="application.userRole" content={user.role} />
        <ButtonsContainer>
          <Button
            text="application.changPassword"
            primary
            click={() => dispatch(showModal(<UpdatePass />))}
          />
          {biometric !== 'hidden' ? (
            <Button
              text={
                biometric === 'on'
                  ? 'application.biometricDisable'
                  : 'application.biometricEnable'
              }
              click={() => void onBiometric()}
            />
          ) : null}
          <Button
            text="application.logoutEverywhere"
            click={() => logoutEverywhere(true)}
          />
          <Button
            text="application.deleteAccount"
            danger
            click={() => dispatch(showModal(<DeleteAccountConfirmation />))}
          />
        </ButtonsContainer>
      </Section>
      <Section highlight>
        <SectionHeader title="application.contactData" />
        <Row label="application.mail" content={user.email} />
        <Row label="application.phone" content={user.phone} />
        {role === UserRole.user && (
          <>
            <Row label="application.country" content={user.country} />
            <Row label="application.city" content={user.city} />
            <Row label="application.street" content={user.street} />
            <Row label="application.postCode" content={user.postCode} />
          </>
        )}
      </Section>
      {role === UserRole.user && (
        <Section highlight>
          <SectionHeader title="application.contactCompanyData" />
          <Row
            label="application.companyName"
            content={user.companyData.companyName}
          />
          <Row label="application.nip" content={user.companyData.nip} />
          <Row
            label="application.country"
            content={user.companyData.companyCountry}
          />
          <Row
            label="application.city"
            content={user.companyData.companyCity}
          />
          <Row
            label="application.street"
            content={user.companyData.companyStreet}
          />
          <Row
            label="application.postCode"
            content={user.companyData.companyPostCode}
          />
        </Section>
      )}
    </>
  );
};

export default UserData;
