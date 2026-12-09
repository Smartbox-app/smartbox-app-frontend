import { UserRole } from 'smartbox-types';
import { i18next } from 'src/i18n/i18n';
import { formatUserRole } from 'src/utils/format-user-role';

describe('formatUserRole', () => {
  afterEach(async () => {
    await i18next.changeLanguage('pl');
  });

  it('labels every role', async () => {
    await i18next.changeLanguage('pl');

    expect(formatUserRole(UserRole.admin)).toBe('Superadministrator');
    expect(formatUserRole(UserRole.client)).toBe('Administrator');
    expect(formatUserRole(UserRole.worker)).toBe('Pracownik');
    expect(formatUserRole(UserRole.user)).toBe('Użytkownik');
  });

  it('translates roles with the active language', async () => {
    await i18next.changeLanguage('en');

    expect(formatUserRole(UserRole.admin)).toBe('Superadministrator');
    expect(formatUserRole(UserRole.client)).toBe('Administrator');
    expect(formatUserRole(UserRole.worker)).toBe('Employee');
    expect(formatUserRole(UserRole.user)).toBe('User');
  });

  it('keeps an unknown role and blanks a missing one', () => {
    expect(formatUserRole('other')).toBe('other');
    expect(formatUserRole(null)).toBe('');
  });
});
