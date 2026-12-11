import styled from 'styled-components';

import { __ } from 'src/helpers/i18n';
import { dateOnly } from 'src/utils/format-date';

type PeriodStatusProps = {
  paid: boolean;
  paymentTo: Date;
};

const StyledPeriodStatus = styled('div')<{ $paid: boolean }>(
  ({ $paid, theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing,
    color: $paid ? theme.colors.success : theme.colors.danger,
    lineHeight: '1.5',
  }),
);

export const PeriodStatus = ({ paid, paymentTo }: PeriodStatusProps) => {
  return (
    <StyledPeriodStatus $paid={paid}>
      <span className={`fa fa-${paid ? 'check' : 'times'}`} />
      <strong>{paid ? __('application.periodPaid') : __('application.periodUnpaid')}</strong>
      {!paid
        ? ` (${__('application.periodPaymentTo', {
            date: dateOnly(paymentTo),
          })})`
        : null}
    </StyledPeriodStatus>
  );
};
