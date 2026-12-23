#!/usr/bin/env node
/**
 * App Store / Google Play screenshots for every tenant in build-mobile-app.mjs.
 *
 * Phone:  402×874 CSS px × deviceScaleFactor 3 = 1206×2622 (iPhone 16 Pro).
 *         Width stays under the 768px mobile layout breakpoint.
 * Tablet: 1032×1376 CSS px × deviceScaleFactor 2 = 2064×2752 (iPad Pro 13").
 *
 *   node scripts/store-screenshots.mjs
 *   node scripts/store-screenshots.mjs --app=aplikacja
 *   node scripts/store-screenshots.mjs --platform=ios
 *   node scripts/store-screenshots.mjs --form=tablet
 *   node scripts/store-screenshots.mjs --headed
 *
 * Accounts: scripts/store-screenshots.accounts.json (gitignored).
 * Output:   store-screenshots/<app>/{ios,android,ios-tablet,android-tablet}/01-login.png … 06-summary.png
 */

import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'store-screenshots');
const ACCOUNTS_PATH = path.join(ROOT, 'scripts/store-screenshots.accounts.json');
const withShot = (form) => ({
  ...form,
  shot: {
    width: form.viewport.width * form.scale,
    height: form.viewport.height * form.scale,
  },
});

const FORMS = {
  phone: withShot({
    name: 'phone',
    viewport: { width: 402, height: 874 },
    scale: 3,
    folder: (platform) => platform,
  }),
  tablet: withShot({
    name: 'tablet',
    viewport: { width: 1032, height: 1376 },
    scale: 2,
    folder: (platform) => `${platform}-tablet`,
  }),
};

const arg = (name) => {
  const hit = process.argv.find((item) => item.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
};

const headed = process.argv.includes('--headed');
const onlyApp = arg('app');
const platformArg = arg('platform') || 'both';
const platforms =
  platformArg === 'both' ? ['android', 'ios'] : [platformArg];
const formArg = arg('form') || 'both';
const forms =
  formArg === 'both' ? [FORMS.phone, FORMS.tablet] : [FORMS[formArg]];

if (!platforms.every((item) => item === 'android' || item === 'ios')) {
  throw new Error('--platform must be ios, android, or both');
}
if (!forms.every(Boolean)) {
  throw new Error('--form must be phone, tablet, or both');
}

const mobileApps = () => {
  const source = fs.readFileSync(path.join(ROOT, 'build-mobile-app.mjs'), 'utf8');
  const block = source.match(/const folderToAppName = \{([\s\S]*?)\n\};/);
  if (!block) throw new Error('folderToAppName not found in build-mobile-app.mjs');
  return [...block[1].matchAll(/^\s*([A-Za-z0-9_]+):/gm)].map((match) => match[1]);
};

const pngSize = (file) => {
  const buf = fs.readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
};

const reveal = async (locator) => {
  await locator.evaluate((el) => {
    el.scrollIntoView({ block: 'start', inline: 'nearest' });
  });
};

const waitForImages = async (page) => {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const pending = new Set();
        const track = (img) => {
          if (!(img instanceof HTMLImageElement)) return;
          if (!img.getAttribute('src') || img.complete) return;
          if (img.loading === 'lazy') img.loading = 'eager';
          if (pending.has(img)) return;
          pending.add(img);
          const done = () => pending.delete(img);
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        };

        document.querySelectorAll('img').forEach(track);
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (node instanceof HTMLImageElement) track(node);
              if (node instanceof Element) node.querySelectorAll('img').forEach(track);
            }
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });

        const started = Date.now();
        const tick = () => {
          const settled = pending.size === 0 && Date.now() - started > 400;
          if (settled || Date.now() - started > 20_000) {
            observer.disconnect();
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        tick();
      }),
  );
};

const hideStoreChrome = async (page) => {
  await page.evaluate(() => {
    const hide = (el) => {
      if (el instanceof HTMLElement) el.style.setProperty('display', 'none', 'important');
    };

    for (const el of document.querySelectorAll('body *')) {
      const own = [...el.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent || '')
        .join('')
        .trim();
      if (own.includes('©')) hide(el);
    }

    for (const el of document.querySelectorAll('button, a')) {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text === 'Zarządzaj cookies' || text === 'Manage cookies') hide(el);
    }

    for (const heading of document.querySelectorAll('h1, h2, h3, h4')) {
      if ((heading.textContent || '').trim() === 'Promocje') {
        hide(heading.closest('section') || heading.parentElement);
      }
    }

    document.querySelectorAll('.notification-container, .notification').forEach(hide);

    const langButton = [...document.querySelectorAll('button')].find((button) =>
      /^(PL|EN|DE|CS|CZ|UA)$/.test((button.textContent || '').trim()),
    );
    let wrap = langButton?.parentElement ?? null;
    while (wrap && wrap.parentElement && wrap.parentElement !== document.body) {
      const prev = wrap.previousElementSibling;
      if (
        prev instanceof HTMLElement &&
        !prev.querySelector('input, form, h1, button') &&
        (prev.textContent || '').trim()
      ) {
        hide(prev);
        break;
      }
      wrap = wrap.parentElement;
    }

    for (const section of document.querySelectorAll('section')) {
      if (section.querySelector('h1, h2, h3, h4')) continue;
      if (section.querySelector('.notification-marker')) hide(section);
    }
  });
};

const shot = async (page, file, { scroll = 'top', expected } = {}) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.addStyleTag({
    content: '[data-testid="app-version"]{display:none!important}',
  });
  if (scroll === 'top') {
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.scrollingElement?.scrollTo(0, 0);
    });
  }
  await waitForImages(page);
  await hideStoreChrome(page);
  await page.screenshot({ path: file, animations: 'disabled' });
  const size = pngSize(file);
  if (size.width !== expected.width || size.height !== expected.height) {
    throw new Error(
      `${path.basename(file)} is ${size.width}×${size.height}, expected ${expected.width}×${expected.height}`,
    );
  }
  if (!file.includes('_shared')) console.log(`  ${path.relative(ROOT, file)}`);
};

const saveShared = (file, name, form) => {
  for (const platform of platforms) {
    const dest = path.join(
      path.dirname(path.dirname(file)),
      form.folder(platform),
      name,
    );
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file, dest);
    console.log(`  ${path.relative(ROOT, dest)}`);
  }
};

const hideSocial = async (page) => {
  await page.evaluate(() => {
    for (const button of document.querySelectorAll('button')) {
      const text = button.textContent || '';
      if (/facebook|google/i.test(text)) button.style.display = 'none';
    }
  });
};

const loginButton = (page) =>
  page.getByRole('button', { name: 'Zaloguj się', exact: true });

const dismissCookies = async (page) => {
  const accept = page.getByRole('button', { name: 'Akceptuję' });
  if (await accept.isVisible().catch(() => false)) await accept.click();
};

const login = async (page, host, emails, password) => {
  let detail = 'stayed on the login page';
  for (const email of emails) {
    await page.goto(`https://${host}/login`, { waitUntil: 'domcontentloaded' });
    await loginButton(page).waitFor();
    await dismissCookies(page);
    await page.locator('#email').fill(email);
    await page.locator('#pwd').fill(password);
    await loginButton(page).click();
    try {
      await page.waitForURL((url) => !url.pathname.startsWith('/login'), {
        timeout: 12_000,
      });
      return email;
    } catch (error) {
      const rejected = await page
        .getByText('Niepoprawne dane logowania')
        .first()
        .isVisible()
        .catch(() => false);
      detail = rejected
        ? `server rejected ${email}`
        : error instanceof Error
          ? error.message
          : String(error);
    }
  }
  throw new Error(`login failed for ${host}: ${detail}`);
};

const ensurePolish = async (page) => {
  const greeting = page.locator('h1').filter({
    hasText: /Cześć|Hi\b|Hallo|Dobrý den|Добрий день/,
  });
  await greeting.waitFor();
  if ((await greeting.innerText()).includes('Cześć')) return;

  await page
    .getByRole('button', { name: /^(PL|EN|DE|CS|CZ|UA)$/ })
    .evaluate((el) => {
      el.click();
    });
  await page.getByRole('button', { name: 'PL', exact: true }).evaluate((el) => {
    el.click();
  });
  await page.locator('h1').filter({ hasText: 'Cześć' }).waitFor();
};

const clickRadio = async (page, selector) => {
  const radio = page.locator(selector).first();
  await radio.waitFor({ state: 'attached' });
  await radio.evaluate((el) => {
    const label = el.closest('label');
    (label || el).click();
  });
};

const publish = async (page, dir, name, form, options) => {
  const file = path.join(dir, '_shared', name);
  await shot(page, file, { ...options, expected: form.shot });
  saveShared(file, name, form);
};

const openOrder = async (page, host, base) => {
  await page.goto(`https://${host}/${base}/order`, { waitUntil: 'domcontentloaded' });
  try {
    await page.getByRole('heading', { name: /Proszę wybrać/ }).waitFor();
  } catch {
    throw new Error(`new rental did not open (${page.url()})`);
  }
  await page.waitForFunction(
    () =>
      document.querySelector(
        'label.single-stock-option:not(.single-stock-option-disable) input',
      ) || document.querySelector('.map-marker'),
  );
};

const chooseStock = async (page, stockId) => {
  if (stockId) {
    await page.locator(`[id="${stockId}"]`).evaluate((el) => {
      (el.closest('label') || el).click();
    });
  } else {
    await page.locator('.map-marker').first().evaluate((el) => {
      el.parentElement?.click();
    });
  }
  await page.waitForURL((url) => url.searchParams.has('stock'), { timeout: 10_000 });
};

const sizeIsAvailable = async (page) => {
  await page.getByRole('heading', { name: /Proszę wybrać rozmiar/ }).waitFor();
  try {
    await page.locator('input[type="radio"]:not([disabled])').first().waitFor({
      state: 'attached',
      timeout: 8_000,
    });
    return true;
  } catch {
    return false;
  }
};

const stockWithAvailableSize = async (page, host, base) => {
  await openOrder(page, host, base);
  const ids = await page
    .locator('label.single-stock-option:not(.single-stock-option-disable) input')
    .evaluateAll((els) => els.map((el) => el.id));
  const candidates = ids.length ? ids : [null];

  for (const stockId of candidates) {
    if (!page.url().includes('/order') || /\/order\/[^/?]+/.test(page.url())) {
      await openOrder(page, host, base);
    }
    await chooseStock(page, stockId);
    await page.getByRole('button', { name: 'Dalej' }).click();
    if (await sizeIsAvailable(page)) return;
  }

  throw new Error('no available box size');
};

const captureTenant = async (browser, app, account, form) => {
  const context = await browser.newContext({
    viewport: form.viewport,
    deviceScaleFactor: form.scale,
    locale: 'pl-PL',
    isMobile: form.name === 'phone',
    hasTouch: true,
    colorScheme: 'light',
  });
  await context.addInitScript(() => {
    localStorage.setItem('cookies', 'accepted');
    if (!localStorage.getItem('language')) {
      localStorage.setItem('language', JSON.stringify('pl'));
    }
    const style = document.createElement('style');
    style.textContent = '[data-testid="app-version"]{display:none!important}';
    document.documentElement.appendChild(style);
  });

  const page = await context.newPage();
  const dir = path.join(OUT, app);
  for (const platform of platforms) {
    fs.rmSync(path.join(dir, form.folder(platform)), {
      recursive: true,
      force: true,
    });
  }

  try {
    await page.goto(`https://${account.host}/login`, { waitUntil: 'domcontentloaded' });
    await loginButton(page).waitFor();
    await page
      .getByRole('button', { name: /Facebook|Google/ })
      .first()
      .waitFor({ timeout: 4_000 })
      .catch(() => {});
    await dismissCookies(page);

    if (platforms.includes('android')) {
      await shot(page, path.join(dir, form.folder('android'), '01-login.png'), {
        expected: form.shot,
      });
    }
    if (platforms.includes('ios')) {
      await hideSocial(page);
      await shot(page, path.join(dir, form.folder('ios'), '01-login.png'), {
        expected: form.shot,
      });
    }

    const email = await login(page, account.host, account.emails, account.password);
    console.log(`  logged in as ${email}`);

    await page.waitForURL(/\/(user|client|worker|admin)\//);
    const home = page.url().match(/^https?:\/\/[^/]+\/(user|client|worker|admin)/);
    if (!home) throw new Error(`unexpected post-login url ${page.url()}`);
    const base = home[1];

    await page.goto(`https://${account.host}/${base}/main`, {
      waitUntil: 'domcontentloaded',
    });
    await ensurePolish(page);
    const greeting = page.locator('h1').filter({ hasText: 'Cześć' });
    await page.waitForFunction(() => {
      const button = [...document.querySelectorAll('button')].find((el) =>
        /Nowy minimagazyn|Nowa skrytka/.test(el.textContent || ''),
      );
      return button instanceof HTMLButtonElement && !button.disabled;
    });
    await greeting.evaluate((el) => {
      el.textContent = 'Cześć Joe';
    });
    await publish(page, dir, '02-dashboard.png', form);

    try {
      await stockWithAvailableSize(page, account.host, base);
    } catch (error) {
      if (/\/order\/[^/?]+/.test(page.url())) {
        await page.getByRole('button', { name: 'Wróć' }).click();
        await page.getByRole('heading', { name: /Proszę wybrać/ }).waitFor();
        await reveal(page.getByRole('heading', { name: /Proszę wybrać/ }));
        await publish(page, dir, '03-stock.png', form, { scroll: 'keep' });
        await page.getByRole('button', { name: 'Dalej' }).click();
        await page.getByRole('heading', { name: /Proszę wybrać rozmiar/ }).waitFor();
        await reveal(page.getByRole('heading', { name: /Proszę wybrać rozmiar/ }));
        await publish(page, dir, '04-size.png', form, { scroll: 'keep' });
      }
      throw error;
    }
    await page.getByRole('button', { name: 'Wróć' }).click();
    await page.getByRole('heading', { name: /Proszę wybrać/ }).waitFor();
    await reveal(page.getByRole('heading', { name: /Proszę wybrać/ }));
    await publish(page, dir, '03-stock.png', form, { scroll: 'keep' });
    await page.getByRole('button', { name: 'Dalej' }).click();

    await page.getByRole('heading', { name: /Proszę wybrać rozmiar/ }).waitFor();
    await clickRadio(page, 'input[type="radio"]:not([disabled])');
    await page.waitForURL((url) => url.searchParams.has('group'));
    await reveal(page.getByRole('heading', { name: /Proszę wybrać rozmiar/ }));
    await publish(page, dir, '04-size.png', form, { scroll: 'keep' });
    await page.getByRole('button', { name: 'Dalej' }).click();

    await page.getByText('Wybierz datę rozpoczęcia wynajmu').waitFor();
    await page.locator('.flatpickr-calendar').first().waitFor();
    await reveal(page.getByText('Wybierz datę rozpoczęcia wynajmu'));
    await publish(page, dir, '05-date.png', form, { scroll: 'keep' });
    const next = page.getByRole('button', { name: 'Dalej' });
    const satisfyAddons = async () => {
      await page.locator('ul').evaluateAll((lists) => {
        for (const list of lists) {
          const buttons = [...list.querySelectorAll('li[role="button"]')];
          if (!buttons.length) continue;
          const selected = buttons.some(
            (el) => Number.parseInt(getComputedStyle(el).fontWeight, 10) >= 500,
          );
          if (!selected) buttons[0].click();
        }
      });
      await page.waitForTimeout(400);
      await page.locator('input[type="checkbox"]').evaluateAll((els) => {
        for (const el of els) {
          if (el instanceof HTMLInputElement && !el.checked && !el.disabled) el.click();
        }
      });
      const file = page.locator('input[type="file"]');
      if (await file.count()) {
        await file.first().setInputFiles({
          name: 'item.png',
          mimeType: 'image/png',
          buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
            'base64',
          ),
        });
      }
    };
    try {
      await next.click({ timeout: 8_000 });
    } catch {
      await satisfyAddons();
      try {
        await next.click({ timeout: 12_000 });
      } catch {
        await satisfyAddons();
        try {
          await next.click({ timeout: 8_000 });
        } catch {
          throw new Error('date step Next stayed disabled (required addon or missing price)');
        }
      }
    }

    await page.getByText('Szczegóły ceny').waitFor();
    await page.waitForFunction(
      () => !document.querySelector('.spinner-container.overlay'),
    );
    await page.getByText('Szczegóły ceny').evaluate((el) => {
      el.scrollIntoView({ block: 'center' });
    });
    await publish(page, dir, '06-summary.png', form, { scroll: 'keep' });
  } finally {
    fs.rmSync(path.join(dir, '_shared'), { recursive: true, force: true });
    await context.close();
  }
};

const main = async () => {
  if (!fs.existsSync(ACCOUNTS_PATH)) {
    throw new Error(`Missing ${ACCOUNTS_PATH}`);
  }
  const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_PATH, 'utf8'));
  const apps = mobileApps().filter((app) => !onlyApp || app === onlyApp);
  if (onlyApp && apps.length === 0) {
    throw new Error(`'${onlyApp}' is not in build-mobile-app.mjs`);
  }

  const browser = await chromium.launch({ headless: !headed });
  const failed = [];

  try {
    for (const app of apps) {
      const account = accounts[app];
      if (!account) {
        console.log(`\n${app}: no account, skipped`);
        continue;
      }
      console.log(`\n${app} (${account.host})`);
      try {
        for (const form of forms) {
          console.log(`  ${form.name} ${form.shot.width}×${form.shot.height}`);
          await captureTenant(browser, app, account, form);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failed.push(`${app}: ${message}`);
        console.error(`  FAILED ${message}`);
      }
    }
  } finally {
    await browser.close();
  }

  if (failed.length) {
    console.error(`\n${failed.length} tenant(s) failed:\n${failed.join('\n')}`);
    process.exit(1);
  }
  const sizes = forms
    .map((form) => `${form.name} ${form.shot.width}×${form.shot.height}`)
    .join(', ');
  console.log(`\nDone. ${sizes} in ${path.relative(ROOT, OUT)}/`);
};

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
