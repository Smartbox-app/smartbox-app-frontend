import { UserRole } from 'smartbox-types';
import { __ } from 'src/helpers/i18n';

const ROLE_LABEL_KEY: Record<UserRole, string> = {
  [UserRole.admin]: 'application.role.admin',
  [UserRole.client]: 'application.role.client',
  [UserRole.worker]: 'application.role.worker',
  [UserRole.user]: 'application.role.user',
};

/** Stored role → i18n key. Filter dropdowns search by the stored value. */
export const userRoleSearchLabels: Record<string, string> = ROLE_LABEL_KEY;

export const formatUserRole = (role?: string | null) => {
  const key = role ? ROLE_LABEL_KEY[role as UserRole] : undefined;
  return key ? __(key) : role ?? '';
};
