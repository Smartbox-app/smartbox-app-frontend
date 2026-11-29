import { isAfter, isBefore } from 'date-fns';
import { useMemo } from 'react';
import styled from 'styled-components';

import { PeriodEntity, RentDescription, RentPaymentType } from 'smartbox-types';
import { Alert } from 'src/components/Common';
import { RentAttachedFileButton } from 'src/components/Common/RentAttachedFileButton';
import { Card } from 'src/components/ui';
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

const StyledPeriodHeader = styled('h4')(({ theme }) => ({
  color: theme.colors.text.primary,
  fontWeight: 700,
  fontSize: '1rem',
  margin: 0,
}));

const StyledSubHeader = styled('h4')(({ theme }) => ({
  color: theme.colors.text.primary,
  fontWeight: 700,
  margin: 0,
  fontSize: '0.95rem',
}));

const StyledSinglePeriod = styled(Card)(({ theme }) => ({
  marginBottom: theme.spacing * 3,
  cursor: 'default',
  alignItems: 'stretch',
  justifyContent: 'flex-start',
  minHeight: 0,
  height: 'auto',
  flex: 'none',
  border: `1px solid ${theme.colors.border.primary}`,
  borderLeft: `4px solid ${theme.colors.primary}`,
}));

const PeriodHead = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: theme.spacing * 3,
  width: '100%',
}));

const PeriodMeta = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing,
  minWidth: 0,
}));

const PeriodPrice = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  flexShrink: 0,
  gap: theme.spacing,
  span: {
    fontSize: 12,
    color: theme.colors.text.secondary,
  },
  strong: {
    fontWeight: 700,
    color: theme.colors.primary,
    fontSize: '1.05rem',
  },
}));

const PeriodPayment = styled('p')(({ theme }) => ({
  margin: 0,
  color: theme.colors.text.secondary,
  fontSize: '0.9rem',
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
              <PeriodHead>
                <PeriodMeta>
                  <StyledPeriodHeader>
                    {line.finishAt && !isOpenEnded
                      ? `${dateOnly(line.startAt)} - ${dateOnly(line.finishAt)}`
                      : dateOnly(line.startAt)}
                  </StyledPeriodHeader>
                  {isOpenEnded ? null : (
                    <PeriodPayment>
                      {__('application.paymentType')} -{' '}
                      {line.paymentType || paymentType
                        ? __(
                            getPaymentTypeLabel(
                              (line.paymentType || paymentType)!,
                            ),
                          )
                        : null}
                    </PeriodPayment>
                  )}
                </PeriodMeta>
                <PeriodPrice>
                  <span>{__('application.price')}</span>
                  <strong>{formatPrice(Number(line.cost))}</strong>
                </PeriodPrice>
              </PeriodHead>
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
    </>
  );
};
