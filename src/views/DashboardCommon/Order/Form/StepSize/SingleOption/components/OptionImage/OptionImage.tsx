import styled, { DefaultTheme } from 'styled-components';

import { BoxGroupUserRes } from 'smartbox-types';
import { useFileStorage } from 'src/hooks/useFileStorage';
import { StockImage } from 'src/icons/StockImage';

export type OptionImageProps = {
  option: BoxGroupUserRes;
};

const StyledOptionWrapper = styled('div')(({ theme, $isDisabled }: { theme: DefaultTheme, $isDisabled: boolean }) => ({
  padding: theme.spacing * 2.5,
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  opacity: $isDisabled ? 0.7 : 1,
  filter: $isDisabled ? 'grayscale(100%)' : 'none',
  zIndex: -1
}));

const StyledPlaceholder = styled('div')(({ theme }) => ({
  flex: 1,
  width: '100%',
  padding: theme.spacing * 2.5,
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  svg: {
    fill: '#f8f8f7',
    width: '60%',
    height: '100%',
  },
}));

export const OptionImage = ({ option }: OptionImageProps) => {
  const { getAssetPath } = useFileStorage();
  return (
    <>
      {option.image ? (
        <StyledOptionWrapper $isDisabled={!option.available}>
          <img
            src={getAssetPath('box-group', option.image)}
            alt={option.name}
          />
        </StyledOptionWrapper>
      ) : (
        <StyledPlaceholder>
          <StockImage />
        </StyledPlaceholder>
      )}
    </>
  );
};
