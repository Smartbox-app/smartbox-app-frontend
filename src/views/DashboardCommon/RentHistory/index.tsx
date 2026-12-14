import { isAfter, isBefore } from 'date-fns';
import { useMemo } from 'react';
import styled from 'styled-components';

import { PeriodEntity, RentDescription, RentPaymentType } from 'smartbox-types';
import { Alert } from 'src/components/Common';
import { RentAttachedFileButton } from 'src/components/Common/RentAttachedFileButton';
import { Card, Header } from 'src/components/ui';
import { __ } from 'src/helpers/i18n';
import { dateOnly } from 'src/utils/format-date';
import { formatPrice } from 'src/utils/format-price';
import {
  hasViewableAgreementPeriod,
  resolveRentAgreementForDescriptionLine,
} from 'src/utils/rent-agreement';

import { ButtonsContainer } from 'src/components/Layout';

import { RentAgreementButton } from '../SingleRentDetail/RentAgreementButton';
import { PeriodStatus } from './components/PeriodStatus';

interface Props {
  description: RentDescription[];
  rentId: string;
  paymentType?: RentPaymentType;
  periods?: PeriodEntity[];
  decisionFinishAt?: Date;
  isOpenEnded?: boolean;
}

const StyledSinglePeriod = styled(Card)(({ theme }) => ({
  marginBottom: theme.spacing * 3,
  cursor: 'default',
  alignItems: 'stretch',
  justifyContent: 'flex-start',
  minHeight: 0,
  height: 'auto',
  flex: 'none',
  border: `1px solid ${theme.colors.border.primary}`,
}));

const DetailsList = styled('ul')({
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  margin: 0,
  padding: 0,
});

const StyledCard = styled(Card)({
  minHeight: 0,
  cursor: 'default',
});

const DetailsRow = styled('li')(({ theme }) => ({
  fontSize: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  borderBottom: `1px solid ${theme.colors.border.secondary}`,
  padding: `${theme.spacing * 2}px 0`,
  '&:last-child': {
    borderBottom: 'none',
    paddingBottom: 0,
  },
  '&:first-child': {
    paddingTop: 0,
  },
}));

const RowPrice = styled('div')({
  fontSize: 14,
  fontWeight: 300,
});

const StyledRentAgreementButton = styled('div')({
  display: 'flex',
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
      {[...description].reverse().map((line, index) => {
        const resolvedAgreement = resolveRentAgreementForDescriptionLine(
          line,
          periods,
        );

        const selectedAddons = (line.addons ?? []).filter(
          (addon) =>
            addon.selectedVariantId || addon.selectedVariantName || addon.file,
        );

        return (
          <StyledSinglePeriod key={index}>
            <Header variant="h2">
              {line.finishAt && !isOpenEnded
                ? `${dateOnly(line.startAt)} - ${dateOnly(line.finishAt)}`
                : dateOnly(line.startAt)}
            </Header>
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
            <StyledCard hovered>
              <DetailsList>
                {isOpenEnded ? null : (
                  <DetailsRow>
                    <Header variant="h3">
                      {__('application.paymentType')}
                    </Header>
                    {line.paymentType || paymentType ? (
                      <strong>
                        {__(
                          getPaymentTypeLabel(
                            (line.paymentType || paymentType)!,
                          ),
                        )}
                      </strong>
                    ) : null}
                  </DetailsRow>
                )}
                <DetailsRow>
                  <Header variant="h3">{__('application.price')}</Header>
                  <RowPrice>
                    <strong>{formatPrice(Number(line.cost))}</strong>
                  </RowPrice>
                </DetailsRow>
                {selectedAddons.map((addon) => (
                  <DetailsRow key={addon.id}>
                    <div>
                      <Header variant="h3">{addon.name}</Header>
                      {addon.selectedVariantName ? (
                        <strong>{addon.selectedVariantName}</strong>
                      ) : null}
                    </div>
                    {typeof addon.price === 'number' ? (
                      <RowPrice>
                        <strong>{formatPrice(Number(addon.price))}</strong>
                      </RowPrice>
                    ) : null}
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
                    <ButtonsContainer>
                      {addon.file ? (
                        <RentAttachedFileButton
                          rentId={rentId}
                          fileName={addon.file}
                        />
                      ) : null}
                    </ButtonsContainer>
                  </DetailsRow>
                ))}
              </DetailsList>
            </StyledCard>
            {isOpenEnded ||
            line.paymentType === RentPaymentType.Installments ? (
              <>
                <Header variant="h2">{__('application.periods')}</Header>
                <StyledCard hovered>
                  <DetailsList>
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
                      .map((period, periodIndex) => {
                        return (
                          <DetailsRow
                            key={`${String(period.startAt)}-${String(period.finishAt)}-${periodIndex}`}
                          >
                            <Header variant="h3">
                              {dateOnly(period.startAt)} -{' '}
                              {dateOnly(period.finishAt)}
                            </Header>
                            <RowPrice>
                              <strong>{formatPrice(period.value)}</strong>
                            </RowPrice>
                            <span><PeriodStatus paid={period.paid} paymentTo={period.paymentTo} />
                              {period.paid ? (
                                   <>
                                <span className='fa fa-check' />
                                {__('application.periodPaid')}
                                </>
                              ) : (
                                <>
                                <span className='fa fa-times' />
                                  {__('application.periodUnpaid')} (
                                  {__('application.periodPaymentTo', {
                                    date: dateOnly(period.paymentTo),
                                  })}
                                  )
                                </>
                              )}
                            </span>
                          </DetailsRow>
                        );
                      })}
                  </DetailsList>
                </StyledCard>
              </>
            ) : null}
          </StyledSinglePeriod>
        );
      })}
    </>
  );
};
