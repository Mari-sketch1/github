import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const port = process.env.PORT ?? '4174';
const working = fileURLToPath(new URL('../', import.meta.url));
const child = spawn('php', ['-S', '127.0.0.1:' + port, '-t', 'dist', 'scripts/router.php'], {
  cwd: working, stdio: 'inherit',
  env: { ...process.env, PUT_DEV: '1', PUT_ORIGIN: 'http://127.0.0.1:' + port,
    PUT_PRIVATE_DIR: process.env.PUT_PRIVATE_DIR ?? working + '.put-private' }
});
child.on('error', () => { console.error('Для этого режима требуются PHP, PDO SQLite и mbstring.'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 0; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
