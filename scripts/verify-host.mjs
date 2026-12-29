// Read-only acceptance checks. Never print response bodies or follow redirects.
const usage = 'Использование: node scripts/verify-host.mjs https://your-host';

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

function parseOrigin(args) {
  requireCheck(args.length === 1, usage);
  let url;
  try { url = new URL(args[0]); } catch { throw new Error(usage); }
  requireCheck(url.protocol === 'https:' && !url.username && !url.password &&
    url.pathname === '/' && !url.search && !url.hash, usage);
  return url.origin;
}

async function verify(origin) {
  function localUrl(value, base = origin + '/') {
    let url;
    try { url = new URL(value, base); } catch { throw new Error('Некорректный URL ресурса'); }
    requireCheck(url.origin === origin && !url.username && !url.password && !url.hash,
      'Ресурс должен принадлежать заданному HTTPS-origin');
    return url;
  }

  async function get(url, types) {
    const signal = AbortSignal.timeout(15000);
    let response;
    try {
      response = await fetch(url, {
        method: 'GET', redirect: 'manual', credentials: 'omit',
        referrerPolicy: 'no-referrer', signal,
        headers: { Accept: types.join(', ') }
      });
    } catch { throw new Error('Сетевая ошибка или тайм-аут'); }
    requireCheck(response.status === 200, 'Ожидался HTTP 200; получен ' + response.status);
    const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    requireCheck(types.includes(type), 'Неверный Content-Type');
    const reader = response.body?.getReader();
    requireCheck(reader, 'Пустой ответ');
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        requireCheck(size <= 2 * 1024 * 1024, 'Ответ превышает 2 МиБ');
        chunks.push(Buffer.from(value));
      }
    } finally { await reader.cancel().catch(() => {}); }
    return Buffer.concat(chunks).toString('utf8');
  }

  function json(text) {
    try { return JSON.parse(text); } catch { throw new Error('Ожидался корректный JSON'); }
  }

  async function step(label, check) {
    try {
      await check();
      console.log('OK: ' + label);
    } catch (error) {
      // Only our fixed diagnostics are printed; network errors and bodies stay private.
      console.error('FAIL: ' + label);
      process.exitCode = 1;
    }
  }

  let manifestUrl;
  await step('Посадочная страница', async () => {
    const html = await get(localUrl('/'), ['text/html']);
    requireCheck(/<!doctype html>/i.test(html) && /<html[\s>]/i.test(html), 'Ожидался HTML');
    const tags = html.match(/<(?:meta|link)\b[^>]*>/gi) ?? [];
    function attr(tag, name) {
      return tag.match(new RegExp('\\s' + name + '\\s*=\\s*["\']([^"\']*)["\']', 'i'))?.[1];
    }
    requireCheck(tags.some(tag => attr(tag, 'name') === 'put-hosted' &&
      attr(tag, 'content') === 'yes'), 'Ожидалась hosted-сборка');
    const link = tags.find(tag => /^<link/i.test(tag) &&
      (attr(tag, 'rel') ?? '').toLowerCase().split(/\s+/).includes('manifest'));
    requireCheck(link && attr(link, 'href'), 'Не найден manifest');
    manifestUrl = localUrl(attr(link, 'href'));
  });

  await step('PWA manifest и стартовая страница', async () => {
    requireCheck(manifestUrl, 'Manifest не найден на странице');
    const manifest = json(await get(manifestUrl, ['application/manifest+json', 'application/json']));
    requireCheck(manifest && typeof manifest.start_url === 'string' && manifest.start_url.length > 0,
      'Не задан start_url');
    const start = localUrl(manifest.start_url, manifestUrl);
    requireCheck(['standalone', 'minimal-ui', 'fullscreen'].includes(manifest.display), 'Неверный display');
    await get(start, ['text/html']);
  });

  await step('Service worker', async () => {
    const worker = await get(localUrl('/sw.js'), ['text/javascript', 'application/javascript']);
    requireCheck(!/BUILD_VERSION|BUILD_ASSETS/.test(worker) &&
      /addEventListener\(\s*['"]install['"]/.test(worker) &&
      /addEventListener\(\s*['"]fetch['"]/.test(worker), 'Не найден собранный service worker');
  });

  await step('Анонимный профиль', async () => {
    const profile = json(await get(localUrl('/api.php?action=profile'), ['application/json']));
    requireCheck(profile && Object.keys(profile).length === 1 && profile.profile === null,
      'Ожидался анонимный профиль');
  });
}

try {
  await verify(parseOrigin(process.argv.slice(2)));
} catch {
  console.error(usage);
  process.exitCode = 1;
}
