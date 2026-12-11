import React from 'react';
import styled from 'styled-components';

import { useNativeUpdateLock } from 'src/components/AppWrapper/update-lock';
import { useTenant } from 'src/hooks/useTenant';
import { useGetVersionQuery } from 'src/queries';
import { getColorForBackground } from 'src/utils/color';
import { textToSimpleMD } from 'src/utils/text-to-simple-md';

const StyledAppMessage = styled.div<{ $inset: boolean }>`
  padding: ${(props) => props.theme.spacing * 4}px;
  padding-top: ${(props) =>
    props.$inset
      ? `calc(${props.theme.spacing * 4}px + env(safe-area-inset-top))`
      : `${props.theme.spacing * 4}px`};
  background-color: ${(props) => props.theme.colors.primary};
  color: ${(props) => getColorForBackground(props.theme.colors.primary)};
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: ${(props) => props.theme.spacing * 2}px;
`;

export const AppMessage = () => {
  const { tenant } = useTenant();
  const { data: config } = useGetVersionQuery();
  const noticeAbove = useNativeUpdateLock() != null;

  const messages: string[] = [
    tenant?.systemMessage,
    ...(config?.messages ?? []),
  ].filter((message) => !!message) as string[];

  if (!messages.length) return null;

  return (
    <StyledAppMessage $inset={!noticeAbove}>
      {messages.map((message, index) => (
        <div key={index}>{textToSimpleMD(message)}</div>
      ))}
    </StyledAppMessage>
  );
};
