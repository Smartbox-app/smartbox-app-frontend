import { isAfter, isBefore } from 'date-fns';
import { useMemo } from 'react';
import styled from 'styled-components';

import { opacify } from 'polished';

import { PeriodEntity, RentDescription, RentPaymentType } from 'smartbox-types';
import { Alert } from 'src/components/Common';
import { RentAttachedFileButton } from 'src/components/Common/RentAttachedFileButton';
import { __ } from 'src/helpers/i18n';
import { dateOnly } from 'src/utils/format-date';
import { formatPrice } from 'src/utils/format-price';
import {
  hasViewableAgreementPeriod,
  resolveRentAgreementForDescriptionLine,
} from 'src/utils/rent-agreement';

import { RentAgreementButton } from '../SingleRentDetail/RentAgreementButton';

interface Props {
  description: RentDescription[];
  rentId: string;
  paymentType?: RentPaymentType;
  periods?: PeriodEntity[];
  decisionFinishAt?: Date;
  isOpenEnded?: boolean;
}

const StyledPeriodHeader = styled('h4')({
  color: '#333',
  fontWeight: 700,
  fontSize: '1rem',
  margin: 0,
});

const StyledSubHeader = styled('h4')({
  color: '#333',
  fontWeight: 700,
  margin: '10px 0',
  fontSize: '0.95rem',
});

const StyledSinglePeriod = styled('li')(({theme}) => ({
  marginBottom: '10px',
  paddingBottom: '10px',
  border: `1px solid ${opacify(0.5, theme.colors.border.primary)}`,
  boxShadow: theme.shadows.soft,
  borderRadius: theme.spacing * 2,
  padding: theme.spacing * 2,
}));

const StyledSinglePaymentPeriod = styled('li')(({ theme }) => ({
  marginBottom: '10px',
  paddingLeft: 10,
  fontSize: '0.9rem',
  borderLeft: `5px solid ${theme.colors.primary}`,
}));

const StyledSingleAddon = styled('li')(({ theme }) => ({
  marginBottom: '10px',
  paddingLeft: 10,
  borderLeft: `5px solid ${theme.colors.secondary}`,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
}));

const StyledRentAgreementButton = styled('div')({
  display: 'flex',
  padding: '16px 0',
});

const AttachedFileButtonContainer = styled('div')({
  padding: '8px 0',
});

const getPaymentTypeLabel = (type: RentPaymentType) => {
  switch (type) {
    case RentPaymentType.InAdvance:
      return 'application.paymentInAdvance';
    case RentPaymentType.Installments:
      return 'application.paymentInstallments';
  }
};

export const RentHistory = ({
  description,
  rentId,
  paymentType,
  periods = [],
  decisionFinishAt,
  isOpenEnded,
}: Props) => {
  const sortedPeriods = useMemo(() => {
    const periodsCopy = [...periods];
    periodsCopy.sort((a, b) =>
      isAfter(new Date(b.startAt), new Date(a.startAt)) ? -1 : 1,
    );
    return periodsCopy;
  }, [periods]);

  return (
    <>
      {decisionFinishAt ? (
        <Alert type="notice">
          {__('application.phrases.rentEndedEarly')}{' '}
          <strong>{dateOnly(decisionFinishAt)}</strong>
        </Alert>
      ) : null}
      <ul>
        {description.map((line, index) => {
          const resolvedAgreement = resolveRentAgreementForDescriptionLine(
            line,
            periods,
          );

          const selectedAddons = (line.addons ?? []).filter(
            (addon) =>
              addon.selectedVariantId ||
              addon.selectedVariantName ||
              addon.file,
          );

          return (
            <StyledSinglePeriod key={index}>
              <StyledPeriodHeader>
                {line.finishAt && !isOpenEnded
                  ? `${dateOnly(line.startAt)} - ${dateOnly(line.finishAt)}`
                  : dateOnly(line.startAt)}
              </StyledPeriodHeader>
              {hasViewableAgreementPeriod(line, periods) ? (
                <StyledRentAgreementButton>
                  <RentAgreementButton
                    rentId={rentId}
                    periodIndex={index}
                    documentId={resolvedAgreement.documentId}
                    agreement={resolvedAgreement.agreement}
                  />
                </StyledRentAgreementButton>
              ) : null}

              <p>
                {__('application.price')} - {formatPrice(Number(line.cost))}
              </p>
              {isOpenEnded ? null : (
                <p>
                  {__('application.paymentType')} -{' '}
                  {line.paymentType || paymentType
                    ? __(
                        getPaymentTypeLabel((line.paymentType || paymentType)!),
                      )
                    : null}
                </p>
              )}

              {selectedAddons.length > 0 ? (
                <div>
                  <StyledSubHeader>
                    {__('application.selectedAddons')}
                  </StyledSubHeader>
                  <ul>
                    {selectedAddons.map((addon) => (
                      <StyledSingleAddon key={addon.id}>
                        <div>
                          <strong>{addon.name}</strong>
                          {typeof addon.price === 'number' &&
                          addon.selectedVariantName ? (
                            <>
                              {' '}
                              - {addon.selectedVariantName} -{' '}
                              {formatPrice(Number(addon.price))}
                            </>
                          ) : null}
                        </div>

                        {addon.acceptance ? (
                          <p>
                            {addon.acceptance} -{' '}
                            <strong>
                              {addon.accepted
                                ? __('application.yes')
                                : __('application.no')}
                            </strong>
                          </p>
                        ) : null}
                        {addon.file ? (
                          <AttachedFileButtonContainer>
                            <RentAttachedFileButton
                              rentId={rentId}
                              fileName={addon.file}
                            />
                          </AttachedFileButtonContainer>
                        ) : null}
                      </StyledSingleAddon>
                    ))}
                  </ul>
                </div>
              ) : null}
              {isOpenEnded ||
              line.paymentType === RentPaymentType.Installments ? (
                <>
                  <StyledSubHeader>{__('application.periods')}</StyledSubHeader>
                  <ul>
                    {sortedPeriods
                      .filter((period) => {
                        if (isOpenEnded) return true;
                        const startsOnOrAfterLine = !isBefore(
                          new Date(period.startAt),
                          new Date(line.startAt),
                        );
                        if (!startsOnOrAfterLine) return false;
                        if (!line.finishAt) return true;
                        return !isAfter(
                          new Date(period.finishAt),
                          new Date(line.finishAt),
                        );
                      })
                      .map((period, index) => {
                        return (
                          <StyledSinglePaymentPeriod
                            key={`${String(period.startAt)}-${String(period.finishAt)}-${index}`}
                          >
                            {dateOnly(period.startAt)} -{' '}
                            {dateOnly(period.finishAt)} -{' '}
                            <strong>{formatPrice(period.value)}</strong> -{' '}
                            {period.paid ? (
                              __('application.periodPaid')
                            ) : (
                              <>
                                {__('application.periodUnpaid')} (
                                {__('application.periodPaymentTo', {
                                  date: dateOnly(period.paymentTo),
                                })}
                                )
                              </>
                            )}
                          </StyledSinglePaymentPeriod>
                        );
                      })}
                  </ul>
                </>
              ) : null}
            </StyledSinglePeriod>
          );
        })}
      </ul>
    </>
  );
};
