import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const folders = ['src', 'scripts', 'tests'];
const files = ['sw.template.js', ...folders.flatMap(folder => readdirSync(folder)
  .filter(file => /\.(m?js)$/.test(file)).map(file => resolve(folder, file)))];
let failed = false;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) failed = true;
}
if (failed) process.exitCode = 1;
else console.log(files.length + ' JavaScript файлов проверены');
