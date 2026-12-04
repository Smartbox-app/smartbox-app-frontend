import { darken } from 'polished';
import styled from 'styled-components';

import { __ } from 'src/helpers/i18n';
import { Fingerprint } from 'src/icons';
import { getColorForBackground } from 'src/utils/color';

const Button = styled.button(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 56,
  height: 56,
  padding: 0,
  border: 'none',
  borderRadius: '50%',
  background: theme.colors.primary,
  color: getColorForBackground(theme.colors.primary),
  boxShadow: theme.shadows.primary,
  cursor: 'pointer',

  svg: {
    width: 28,
    height: 28,
    fill: 'currentColor',
  },

  '&:hover': {
    background: darken(0.1, theme.colors.primary),
  },
}));

export const BiometricLoginButton = ({ onClick }: { onClick: () => void }) => (
  <Button
    type="button"
    aria-label={__('auth.biometricLogin')}
    onClick={onClick}
  >
    <Fingerprint />
  </Button>
);
