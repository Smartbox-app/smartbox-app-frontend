import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import styled from 'styled-components';

import { PageContent, Logo, Spinner } from 'src/components/Branded';
import { ButtonsContainer } from 'src/components/Layout';
import {
  Button,
  CheckBox,
  Form,
  Input,
  Link,
  PageHeader,
  Section,
  Stack,
  Typography,
} from 'src/components/ui';
import { RegisterDto } from 'src/dto/RegisterDto';
import { __ } from 'src/helpers/i18n';
import { useAcceptInviteMutation } from 'src/mutations';
import { ClassValidatorResolver } from 'src/resolvers/ClassValidatorResolver';
import ApiService from 'src/services/api-service';

const RegisterForm = styled('div')(({ theme }) => ({
  width: '100%',
  display: 'flex',
  gap: theme.spacing * 4,
  flexWrap: 'wrap',

  '@media(min-width: 768px)': {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
  },
}));

const LogoContainer = styled('div')({
  display: 'flex',
  justifyContent: 'center',
});

const JoinForm = ({
  email,
  invitationId,
  token,
}: {
  email: string;
  invitationId: string;
  token: string;
}) => {
  const { mutate: acceptInvite, isPending } = useAcceptInviteMutation({
    invitationId,
    token,
  });

  const {
    handleSubmit,
    register,
    formState: { errors },
  } = useForm<RegisterDto>({
    mode: 'onSubmit',
    resolver: ClassValidatorResolver(new RegisterDto()),
    defaultValues: { email },
  });

  return (
    <PageContent>
      <LogoContainer>
        <Logo />
      </LogoContainer>
      <Stack>
        <PageHeader>{__('application.registration')}</PageHeader>

        <Form onSubmit={handleSubmit((data) => acceptInvite(data))}>
          <Stack>
            <Section>
              <RegisterForm>
                <Input
                  label="auth.email"
                  type="email"
                  autoComplete="username"
                  placeholder="auth.email_placeholder"
                  error={errors.email?.message}
                  required
                  {...register('email')}
                  disabled
                />
                <Input
                  label="auth.phone"
                  placeholder="auth.phone_placeholder"
                  error={errors.phone?.message}
                  required
                  help="auth.phone_help"
                  {...register('phone')}
                />
                <Input
                  label="auth.first_name"
                  placeholder="auth.first_name_placeholder"
                  error={errors.firstName?.message}
                  required
                  {...register('firstName')}
                />
                <Input
                  label="auth.last_name"
                  placeholder="auth.last_name_placeholder"
                  error={errors.lastName?.message}
                  required
                  {...register('lastName')}
                />
                <Input
                  label="auth.password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="auth.password_placeholder"
                  error={errors.pwd?.message}
                  required
                  {...register('pwd')}
                />
                <Input
                  label="auth.password_confirmation"
                  type="password"
                  autoComplete="new-password"
                  placeholder="auth.password_placeholder"
                  error={errors.pwd2?.message}
                  required
                  {...register('pwd2')}
                />
              </RegisterForm>
            </Section>
            <Section>
              <CheckBox
                {...register('rules')}
                required
                label={
                  <Typography>
                    {__('application.readTheProvisions')}{' '}
                    <Link target="_blank" href="/rules" rel="noreferrer">
                      <u>{__('application.statutes')}</u>
                    </Link>{' '}
                    {__('application.and')}{' '}
                    <Link
                      target="_blank"
                      href="/privacy-policy"
                      rel="noreferrer"
                    >
                      <u>{__('application.privacyPolices')}</u>
                    </Link>{' '}
                    {__('application.acceptContent')}
                  </Typography>
                }
                error={errors.rules?.message}
              />
            </Section>
            <Section variant="transparent">
              <ButtonsContainer center>
                <Button
                  disabled={isPending}
                  size="large"
                  variant="primary"
                  type="submit"
                  text="application.send"
                />
              </ButtonsContainer>
            </Section>
          </Stack>
        </Form>
      </Stack>
    </PageContent>
  );
};

const UserActivation = () => {
  const { invitationId, updateToken } = useParams<{
    invitationId: string;
    updateToken: string;
  }>();

  const { data, isPending, isError } = useQuery({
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

  if (!data?.email) {
    return (
      <PageContent>
        <LogoContainer>
          <Logo />
        </LogoContainer>
        {isPending && !isError ? <Spinner transparent /> : null}
      </PageContent>
    );
  }

  return (
    <JoinForm
      email={data.email}
      invitationId={invitationId}
      token={updateToken}
    />
  );
};

export default UserActivation;
