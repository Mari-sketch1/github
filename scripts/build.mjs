import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const pages = process.argv.includes('--pages');
const hosted = process.argv.includes('--hosted');
if (pages && hosted) throw new Error('Выберите один режим сборки: --pages или --hosted');
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
const inputs = ['index.html', 'style.css', 'manifest.webmanifest', 'assets', 'src'];
for (const input of inputs) await cp(new URL(input, root), new URL(input, dist), { recursive: true });
const board = new URL('index.html', dist);
if (pages || hosted) {
  const raw = await readFile(board, 'utf8');
  const mode = pages ? 'pages' : 'yes';
  await writeFile(board, raw.replace('name="put-hosted" content="no"', 'name="put-hosted" content="' + mode + '"'));
}
if (pages || hosted) {
  const catalogFile = new URL('src/catalog.json', dist);
  const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
  delete catalog.source;
  await writeFile(catalogFile, JSON.stringify(catalog, null, 2) + '\n');
}
const distPath = fileURLToPath(dist);
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => './' + relative(distPath, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort();
const hash = createHash('sha256');
for (const file of files) hash.update(await readFile(new URL(file, dist)));
const version = hash.digest('hex').slice(0, 12);
const template = await readFile(new URL('sw.template.js', root), 'utf8');
await writeFile(new URL('sw.js', dist), template.replace('BUILD_VERSION', version).replace('BUILD_ASSETS', JSON.stringify(['./', ...files])));
if (pages) {
  await writeFile(new URL('.nojekyll', dist), '');
} else {
  await cp(new URL('server/api.php', root), new URL('api.php', dist));
  await cp(new URL('server/schema.sql', root), new URL('schema.sql', dist));
  await cp(new URL('server/htaccess', root), new URL('.htaccess', dist));
}
console.log('Готово: dist/ · ' + version + ' · ' + files.length + ' ресурсов');
