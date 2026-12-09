import { useMutation } from '@tanstack/react-query';
import { useDispatch } from 'react-redux';

import { successNotification } from 'src/actions/notifications';
import { RegisterDto } from 'src/dto/RegisterDto';
import { history } from 'src/history';
import ApiService from 'src/services/api-service';

export const useAcceptInviteMutation = ({
  invitationId,
  token,
}: {
  invitationId: string;
  token: string;
}) => {
  const dispatch = useDispatch();

  return useMutation({
    mutationKey: ['user', 'add-invited'],
    mutationFn: (data: RegisterDto) =>
      ApiService.callFetch(
        'POST',
        'user/add-invited',
        null,
        null,
        {
          phone: data.phone.trim(),
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          pwd: data.pwd,
          pwd2: data.pwd2,
          invitationId,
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
