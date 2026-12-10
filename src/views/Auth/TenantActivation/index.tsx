import { useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import styled from 'styled-components';

import { PageContent, Logo } from 'src/components/Branded';
import { ButtonsContainer } from 'src/components/Layout';
import {
  Button,
  Form,
  Input,
  PageHeader,
  Section,
  Stack,
  Typography,
} from 'src/components/ui';
import { AddInvitedTenantDto } from 'src/dto/AddInvitedTenantDto';
import { __ } from 'src/helpers/i18n';
import { useAddInvitedTenantMutation } from 'src/mutations';
import { ClassValidatorResolver } from 'src/resolvers/ClassValidatorResolver';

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

const TenantActivation = () => {
  const { userId, updateToken } = useParams<{
    userId: string;
    updateToken: string;
  }>();

  const { mutate: activateTenant, isPending } = useAddInvitedTenantMutation({
    userId,
    token: updateToken,
  });

  const {
    handleSubmit,
    register,
    formState: { errors },
  } = useForm<AddInvitedTenantDto>({
    mode: 'onSubmit',
    resolver: ClassValidatorResolver(new AddInvitedTenantDto()),
  });

  return (
    <PageContent>
      <LogoContainer>
        <Logo />
      </LogoContainer>
      <Stack>
        <PageHeader>{__('application.welcomeOnPlatform')}</PageHeader>
        <Typography>
          {__('application.setPasswordToActivateAccount')}
        </Typography>

        <Form onSubmit={handleSubmit((data) => activateTenant(data))}>
          <Stack>
            <Section>
              <RegisterForm>
                <Input
                  label="auth.name"
                  placeholder="auth.name_placeholder"
                  error={errors.name?.message}
                  required
                  maxLength={64}
                  {...register('name')}
                />
                <Input
                  label="auth.identifier"
                  placeholder="auth.identifier_placeholder"
                  error={errors.identifier?.message}
                  required
                  help="auth.identifier_help"
                  maxLength={16}
                  {...register('identifier')}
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

export default TenantActivation;
