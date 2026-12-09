import { useQuery } from '@tanstack/react-query';

import ApiService from 'src/services/api-service';

export const useJoinInvitationQuery = (
  invitationId?: string,
  updateToken?: string,
) =>
  useQuery({
    queryKey: ['join-invitation', invitationId, updateToken],
    enabled: !!invitationId && !!updateToken,
    retry: false,
    queryFn: () =>
      ApiService.callFetch<{ email: string }>(
        'GET',
        `user/join-invitation/${invitationId}/${updateToken}`,
        null,
        null,
        undefined,
        true,
      ),
  });
