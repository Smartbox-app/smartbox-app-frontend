import { expect, test } from '@playwright/test';
import { ApiErrorCode } from 'smartbox-types';
import { expectApiOk, hideCookieBar, login, readActivationToken, readApiResponse, submitRegister } from './helpers';

test('deletes the signed-in account and rejects the next login', async ({ page }) => {
  const stamp = Date.now().toString().slice(-6);
  const email = `e2e-del-${stamp}@example.com`;
  const password = 'E2eDel123';

  await hideCookieBar(page);
  await page.goto('/register');
  await page.locator('#email').fill(email);
  await page.locator('#phone').fill(`+48600${stamp}`);
  await page.locator('#firstName').fill('Ewa');
  await page.locator('#lastName').fill('Testowa');
  await page.locator('#pwd').fill(password);
  await page.locator('#pwd2').fill(password);
  await page.getByText('Zapoznałem/am się z postanowieniami').click();
  await submitRegister(page);

  const { userId, updateToken } = readActivationToken(email);
  await page.goto(`/email-confirmation/${userId}/${updateToken}`);
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });

  await login(page, email, password, /\/user/);
  await page.goto('/user/profile');
  await page.getByRole('button', { name: 'Usuń konto' }).click();

  const modal = page.locator('[data-modal-root]');
  await expect(modal.getByRole('heading', { name: 'Usuń konto' })).toBeVisible();
  const identifier = (await modal.locator('strong').innerText()).trim();
  await page.locator('#identifier').fill(identifier);

  const deleted = page.waitForResponse(
    (response) =>
      response.request().method() === 'DELETE' &&
      response.url().includes(`/user/${userId}`),
  );
  await modal.getByRole('button', { name: 'Usuń konto' }).click();
  await expectApiOk(await deleted);
  await expect(page).toHaveURL(/\/login/);

  const button = page.getByRole('button', { name: 'Zaloguj się' });
  await expect(button).toBeVisible();
  await page.locator('#email').fill(email);
  await page.locator('#pwd').fill(password);
  const rejected = readApiResponse(
    page,
    (response) =>
      response.url().includes('auth/login') && response.request().method() === 'POST',
  );
  await button.click();
  const rejectedResponse = await Promise.race([
    rejected,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('retry')), 4_000)),
  ]).catch(async () => {
    await button.click();
    return rejected;
  });
  expect(rejectedResponse.body.result).not.toBe(1);
  expect(rejectedResponse.body.error_code).toBe(ApiErrorCode.InvalidLoginData);
  await expect(page.getByText('Niepoprawne dane logowania!')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
