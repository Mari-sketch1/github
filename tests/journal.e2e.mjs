import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const local = 'http://127.0.0.1:4173/';
const cloud = 'http://127.0.0.1:4174/';
const todayButton = page => page.getByRole('navigation').getByRole('button', { name: 'Сегодня' });
const nav = (page, name) => page.getByRole('navigation').getByRole('button', { name });
const openVows = page => page.getByRole('button', { name: /^Клятвы: / });
const closeDialog = page => page.getByRole('button', { name: 'Закрыть', exact: true });
const disposable = () => 'Тест-' + Date.now().toString(36) + Math.random().toString(36).slice(3, 8);
const password = 'Случайный тестовый код 8123';
const nameOnly = process.env.PUT_NAME_ONLY === '1';
const cloudCredentials = name => nameOnly ? { name } : { name, password };

async function enterCloudCredentials(page, name) {
  await page.getByLabel('Имя', { exact: true }).fill(name);
  const personalCode = page.getByLabel('Личный код', { exact: true });
  if (nameOnly) await expect(personalCode).toHaveCount(0);
  else await personalCode.fill(password);
}

test('phone: marks, source text, rule categories, diary, calendars and analytics', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(local);
  await expect(page.getByRole('heading', { name: 'Сегодня', exact: true })).toBeVisible();
  await openVows(page).click();
  await page.getByRole('button', { name: 'Добавить: Садхана' }).click();
  await expect(page.getByText('1/4', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '5 XP', exact: true })).toBeVisible();
  const maunavrata = page.getByRole('button', { name: /^Маунаврата: / });
  await maunavrata.click();
  await expect(maunavrata).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(maunavrata).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /таймер маунавраты/i })).toHaveCount(0);
  const everyday = page.getByRole('group', { name: 'Основные ежедневные отметки' });
  const food = everyday.getByRole('button', { name: /Саттвичная пища: / });
  await food.click();
  await expect(food).toHaveAttribute('aria-pressed', 'true');
  await everyday.getByRole('button', { name: 'Формулировка: Саттвичная пища' }).click();
  await expect(everyday.getByText(/не больше 4 категорий за 1 прием/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const tracking = page.getByRole('region', { name: 'Отметки правил' });
  await tracking.getByText('Яма и Нияма', { exact: true }).click();
  const ahimsaHelp = tracking.getByRole('button', { name: 'Формулировка: Ахимса' });
  await ahimsaHelp.click();
  await expect(tracking.getByText(/ни мыслью, ни словом, ни действием/)).toBeVisible();
  await expect(ahimsaHelp).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await ahimsaHelp.click();
  await expect(tracking.getByText(/ни мыслью, ни словом, ни действием/)).toBeHidden();
  await tracking.getByRole('button', { name: 'Ахимса', exact: true }).click();
  const details = page.getByRole('dialog');
  await expect(details.getByText(/ни мыслью, ни словом, ни действием/)).toBeVisible();
  await details.getByRole('button', { name: 'Соблюдала', exact: true }).click();
  await closeDialog(page).click();
  await expect(tracking.getByRole('button', { name: 'Ахимса: Соблюдала' })).toBeVisible();
  await expect(tracking.getByText(/Удалось ли мне бережно/)).toHaveCount(0);
  await tracking.getByText('15 шил', { exact: true }).click();
  await expect(tracking.getByRole('button', { name: 'Прощение', exact: true })).toBeVisible();
  await expect(tracking.getByRole('button', { name: 'Формулировка: Прощение', exact: true })).toHaveCount(0);
  await tracking.getByRole('button', { name: 'По расписанию', exact: true }).click();
  await tracking.getByText('16 пунктов', { exact: true }).click();
  await expect(tracking.getByRole('button', { name: /^Дхармачакра/ }).first()).toBeVisible();
  await tracking.getByRole('button', { name: 'По ситуации', exact: true }).click();
  await tracking.getByText('16 пунктов', { exact: true }).click();
  await expect(tracking.getByRole('button', { name: 'Саттвичная пища', exact: true })).toHaveCount(0);
  await tracking.getByRole('button', { name: /^Голодать согласно предписанной системе/ }).click();
  await expect(details.getByRole('button', { name: 'Добавить ситуацию' })).toBeVisible();
  await closeDialog(page).click();
  await page.getByRole('button', { name: /^Вечерний самоанализ/ }).click();
  await expect(page.getByText('Вопросы дня')).toHaveCount(0);
  await page.getByLabel('Запись дня').fill('Отметила практики и подумала о прошедшем дне.');
  await page.getByRole('button', { name: 'Завершить день' }).click();
  await expect(page.getByRole('button', { name: 'Открыть для правок' })).toBeVisible();
  await todayButton(page).click();
  await expect(page.getByRole('button', { name: '25 XP', exact: true })).toBeVisible();
  await nav(page, 'Правила').click();
  await expect(page.getByText('138 из 138 правил')).toBeVisible();
  await page.getByRole('searchbox').fill('sh.1');
  await expect(page.getByRole('button', { name: /^1 Прощение/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Формулировка: Прощение', exact: true })).toHaveCount(0);
  await page.getByRole('searchbox').fill('p14.14');
  await page.getByRole('button', { name: /^14 Вспомнить клятвы/ }).click();
  await expect(page.getByRole('dialog').getByText('Связанные отметки (1)')).toBeVisible();
  await closeDialog(page).click();
  await nav(page, 'Аналитика').click();
  await expect(page.getByText('Полнота данных')).toBeVisible();
  await nav(page, 'Календарь').click();
  await page.getByRole('button', { name: 'Духовная дата' }).click();
  await page.getByLabel('Название').fill('Пурнима');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.locator('.spiritual-label')).toContainText('Пурнима');
  await expect(page.locator('[aria-current="date"]')).toHaveAttribute('aria-label', /завершён.*Пурнима/);
  expect(errors).toEqual([]);
});

test('export, import and two distinct situations; offline reload keeps records', async ({ page, context }) => {
  await page.goto(local);
  await page.getByRole('button', { name: 'Записать ситуацию' }).click();
  await page.getByRole('searchbox').fill('soc.1');
  await page.getByRole('button', { name: /^Поблагодарите каждого/ }).click();
  await page.getByLabel('Комментарий').fill('Первая ситуация');
  await page.getByRole('button', { name: 'Добавить ситуацию' }).click();
  await expect(page.getByText('Первая ситуация', { exact: true })).toBeVisible();
  await page.getByLabel('Статус').selectOption('missed');
  await page.getByLabel('Комментарий').fill('Вторая ситуация');
  await page.getByRole('button', { name: 'Добавить ситуацию' }).click();
  await expect(page.getByText('Вторая ситуация', { exact: true })).toBeVisible();
  await closeDialog(page).click();
  await page.getByRole('button', { name: 'Настройки' }).click();
  await page.getByText('Резервная копия и данные', { exact: true }).click();
  const exportPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Экспорт JSON' }).click();
  const downloaded = await exportPromise;
  const raw = await readFile(await downloaded.path(), 'utf8');
  expect(raw).toContain('Вторая ситуация');
  await page.locator('#importFile').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
  await page.getByRole('button', { name: 'Заменить данные' }).click();
  await expect(page.getByText('Данные восстановлены')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Сегодня', exact: true })).toBeVisible();
  await nav(page, 'Аналитика').click();
  await expect(page.getByText('2 наблюдений с оценкой')).toBeVisible();
});

test('phone and desktop: centered app layout, bottom navigation and vertically ordered practices', async ({ page }) => {
  await page.goto(local);
  for (const [width, height] of [[360, 800], [390, 844], [430, 932], [1024, 768], [1280, 800], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const tab of ['Сегодня', 'Календарь', 'Аналитика', 'Правила']) {
      await nav(page, tab).click();
      await expect(page.getByRole('heading', { name: tab, exact: true })).toBeVisible();
      const bounds = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth,
        screen: innerWidth,
        bottom: document.querySelector('.bottom-nav').getBoundingClientRect().bottom
      }));
      expect(bounds.document).toBeLessThanOrEqual(bounds.screen);
      expect(Math.abs(bounds.bottom - height + 10)).toBeLessThan(2);
    }
  }
  await todayButton(page).click();
  const main = await page.locator('.app-main').boundingBox();
  const navigation = await page.getByRole('navigation').boundingBox();
  const progress = await page.getByRole('region', { name: 'Прогресс практик' }).boundingBox();
  const practices = await page.getByRole('region', { name: 'Практики', exact: true }).boundingBox();
  expect(main.width).toBeLessThan(740);
  expect(Math.abs(main.x * 2 + main.width - 1440)).toBeLessThan(2);
  expect(navigation.width).toBeLessThan(main.width);
  expect(practices.y).toBeGreaterThan(progress.y + progress.height);
  if (process.env.PUT_SCREENSHOT_DIR) {
    await page.screenshot({ path: join(process.env.PUT_SCREENSHOT_DIR, 'put-desktop.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: join(process.env.PUT_SCREENSHOT_DIR, 'put-mobile.png') });
  }
});

test('two browsers: sign in, remember the session, sync and isolate a different account', async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  const a = await first.newPage();
  const b = await second.newPage();
  const name = disposable();
  await a.goto(cloud + '?cloud');
  await a.getByRole('button', { name: 'Создать профиль', exact: true }).click();
  await enterCloudCredentials(a, name);
  await a.getByRole('button', { name: 'Создать профиль', exact: true }).click();
  await expect(a.getByRole('heading', { name: 'Сегодня', exact: true })).toBeVisible();
  await openVows(a).click();
  await expect(a.getByRole('button', { name: '5 XP', exact: true })).toBeVisible();
  await expect(a.getByText('Синхронизировано')).toBeVisible();
  await b.goto(cloud + '?cloud');
  await enterCloudCredentials(b, name.toLocaleLowerCase('ru'));
  await b.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(b.getByRole('button', { name: '5 XP', exact: true })).toBeVisible();
  await b.reload();
  await expect(b.getByRole('button', { name: '5 XP', exact: true })).toBeVisible();
  await b.getByRole('button', { name: 'Вечерний самоанализ' }).click();
  await b.getByLabel('Запись дня').fill('Заметка со второго устройства');
  await b.getByRole('button', { name: 'Завершить день' }).click();
  await expect(b.getByText('Синхронизировано')).toBeVisible();
  await a.getByRole('button', { name: 'Настройки' }).click();
  await a.getByRole('button', { name: 'Синхронизировать' }).click();
  await closeDialog(a).click();
  await expect(a.getByRole('button', { name: '15 XP', exact: true })).toBeVisible();
  const external = await browser.newContext();
  const c = await external.newPage();
  await c.goto(cloud + '?cloud');
  await c.getByRole('button', { name: 'Создать профиль', exact: true }).click();
  await enterCloudCredentials(c, disposable());
  await c.getByRole('button', { name: 'Создать профиль', exact: true }).click();
  await expect(c.getByRole('button', { name: '0 XP', exact: true })).toBeVisible();
  await Promise.all([first.close(), second.close(), external.close()]);
});

test('PWA manifest is installable in Chromium and a future day cannot be marked', async ({ page }) => {
  await page.goto(local);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const cdp = await page.context().newCDPSession(page);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('crossorigin', 'use-credentials');
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  expect(JSON.parse(manifest.data)).toMatchObject({ id: './', start_url: './', scope: './', display: 'standalone' });
  const installability = await cdp.send('Page.getInstallabilityErrors');
  expect(installability.installabilityErrors).toEqual([]);
  await page.getByRole('button', { name: 'Следующий день', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Дневник дня', exact: true })).toBeVisible();
  await expect(openVows(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Записать ситуацию', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: /^Вечерний самоанализ/ }).click();
  await expect(page.getByRole('button', { name: 'Завершить день' })).toBeDisabled();
});

test('install control opens device instructions and calls an available native prompt during the click', async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener('beforeinstallprompt', event => {
      if (!event.isTrusted) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  });
  await page.goto(cloud + '?cloud');
  const install = page.getByRole('button', { name: 'Установить «Путь»', exact: true });
  await install.click();
  const instructions = page.getByRole('dialog', { name: 'Установить «Путь»' });
  await expect(instructions.getByText('Компьютер', { exact: true })).toBeVisible();
  await instructions.getByText('iPhone и iPad', { exact: true }).click();
  await expect(instructions.getByText(/на экран “Домой”/i)).toBeVisible();
  await closeDialog(page).click();
  await page.evaluate(() => {
    const prompt = new Event('beforeinstallprompt', { cancelable: true });
    prompt.prompt = async () => {
      window.putInstallGesture = navigator.userActivation.isActive;
      return { outcome: 'accepted' };
    };
    window.dispatchEvent(prompt);
  });
  await install.click();
  await expect(install).toBeHidden();
  expect(await page.evaluate(() => window.putInstallGesture)).toBe(true);
  await expect(instructions).toHaveCount(0);
});

test('server rejects unauthenticated writes, checks origin and prevents lost updates', async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: cloud, extraHTTPHeaders: { Origin: cloud.slice(0, -1) } });
  const name = disposable();
  const register = await request.post('api.php?action=register', {
    data: cloudCredentials(name)
  });
  expect(register.status()).toBe(201);
  expect(register.headers()['set-cookie']).toMatch(/httponly.*samesite=strict/i);
  const unauthorized = await playwright.request.newContext({ baseURL: cloud, extraHTTPHeaders: { Origin: cloud.slice(0, -1) } });
  expect((await unauthorized.post('api.php?action=save', { data: {} })).status()).toBe(401);
  expect((await request.post('api.php?action=save', { headers: { Origin: 'https://other.invalid' }, data: {} })).status()).toBe(403);
  const { initialState } = await import('../src/model.js');
  const snapshot = JSON.stringify(initialState());
  const first = await request.post('api.php?action=save', { data: { snapshot, revision: 0 } });
  expect(await first.json()).toEqual({ revision: 1 });
  const stale = await request.post('api.php?action=save', { data: { snapshot, revision: 0 } });
  expect(stale.status()).toBe(409);
  expect(await stale.json()).toMatchObject({ conflict: true, revision: 1 });
  if (nameOnly) {
    expect((await request.post('api.php?action=delete', { data: { name: disposable() } })).status()).toBe(400);
  }
  expect((await request.post('api.php?action=delete', { data: cloudCredentials(name) })).status()).toBe(200);
  expect(await (await request.get('api.php?action=profile')).json()).toEqual(nameOnly ? { profile: null, nameOnly } : { profile: null });
  await Promise.all([request.dispose(), unauthorized.dispose()]);
});

test('Вьяпака шауча is linked to each repetition and supports several meals', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T12:00:00Z'));
  await page.goto(local);
  await page.getByRole('button', { name: 'Добавить: Садхана' }).click();
  await expect(page.getByText('1/4', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Добавить: Асаны' }).click();
  await expect(page.getByText('1/2', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Вьяпака шауча/ }).click();
  const shaoca = page.getByRole('dialog');
  await shaoca.getByLabel('Перед садханой № 1', { exact: true }).selectOption('done');
  await expect(shaoca.getByLabel('Перед садханой № 1', { exact: true })).toHaveValue('done');
  await shaoca.getByLabel('Перед асанами № 1', { exact: true }).selectOption('partial');
  await expect(shaoca.getByLabel('Перед асанами № 1', { exact: true })).toHaveValue('partial');
  await shaoca.getByLabel('Время', { exact: true }).fill('08:15');
  await shaoca.getByRole('button', { name: 'Добавить отметку' }).click();
  await expect(shaoca.locator('.history-entry strong').getByText('Перед приёмом пищи · 08:15 · Выполнено', { exact: true })).toBeVisible();
  await shaoca.getByLabel('Время', { exact: true }).fill('12:25');
  await shaoca.getByLabel('Статус').selectOption('empty');
  await shaoca.getByRole('button', { name: 'Добавить отметку' }).click();
  await expect(shaoca.locator('.history-entry strong').getByText('Перед приёмом пищи · 12:25 · Не отмечено', { exact: true })).toBeVisible();
  await closeDialog(page).click();
  await expect(page.getByRole('button', { name: /Вьяпака шауча.*3 из 4/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Вьяпака шауча.*3 из 4/ })).toBeVisible();
  await nav(page, 'Правила').click();
  await page.getByRole('searchbox').fill('p16.16');
  await page.getByRole('button', { name: /^16 ПСОК/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Тандава/ })).toHaveCount(0);
});
