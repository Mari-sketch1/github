import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.mjs',
  outputDir: process.env.PUT_TEST_ARTIFACTS ?? 'test-results',
  timeout: 35000,
  fullyParallel: false,
  workers: 1,
  use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure' },
  webServer: [
    { command: 'npm start', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI },
    { command: 'npm run start:cloud', url: 'http://127.0.0.1:4174', reuseExistingServer: !process.env.CI,
      env: { PUT_PRIVATE_DIR: process.env.PUT_TEST_PRIVATE_DIR ?? join(tmpdir(), 'put-e2e-' + randomUUID()) } }
  ]
});
