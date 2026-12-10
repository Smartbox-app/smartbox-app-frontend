import { useMutation } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';

import { successNotification } from 'src/actions/notifications';
import { AddInvitedTenantDto } from 'src/dto/AddInvitedTenantDto';
import { history } from 'src/history';
import ApiService from 'src/services/api-service';

export const useAddInvitedTenantMutation = ({
  userId,
  token,
}: {
  userId: string;
  token: string;
}) => {
  const dispatch = useDispatch();

  return useMutation({
    mutationKey: ['user', 'add-invited-tenant'],
    mutationFn: (data: AddInvitedTenantDto) =>
      ApiService.callFetch(
        'POST',
        'user/add-invited-tenant',
        null,
        null,
        {
          name: data.name.trim(),
          identifier: data.identifier.trim(),
          pwd: data.pwd,
          pwd2: data.pwd2,
          userId,
          token,
        },
        true,
      ),
    onSuccess: () => {
      dispatch(successNotification('notification.accountHasBeenActivated'));
      history.push('/');
    },
  });
};
