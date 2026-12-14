import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DevEmailDeliveryAdapter } from '../src/auth/adapters/email-delivery.adapter.js';

test('manual email outbox is private and accepts only synthetic development addresses', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'finflow-outbox-'));
  const previousSettings = {
    FINFLOW_DEV_EMAIL_OUTBOX: process.env.FINFLOW_DEV_EMAIL_OUTBOX,
    NODE_ENV: process.env.NODE_ENV
  };
  t.after(async () => {
    for (const [key, value] of Object.entries(previousSettings)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    DevEmailDeliveryAdapter.clear();
    await rm(directory, { recursive: true, force: true });
  });
  process.env.FINFLOW_DEV_EMAIL_OUTBOX = directory;
  process.env.NODE_ENV = 'development';
  const adapter = new DevEmailDeliveryAdapter();

  await adapter.sendVerificationEmail(' Demo+IOS@finflow.local ', '123456');
  await adapter.sendVerificationEmail('demo+ios@finflow.local', '654321');
  await adapter.sendVerificationEmail('user@example.com', '222222');
  await adapter.sendVerificationEmail('../other@finflow.local', '333333');

  const messagePath = join(directory, 'demo+ios.json');
  assert.deepEqual(await readdir(directory), ['demo+ios.json']);
  assert.equal((await stat(messagePath)).mode & 0o777, 0o600);
  assert.equal(JSON.parse(await readFile(messagePath, 'utf8')).code, '654321');

  await chmod(directory, 0o755);
  await assert.rejects(adapter.sendVerificationEmail('demo+ios@finflow.local', '555555'), /private directory/);
  await chmod(directory, 0o700);

  process.env.NODE_ENV = 'production';
  await adapter.sendVerificationEmail('demo+ios@finflow.local', '444444');
  assert.equal(JSON.parse(await readFile(messagePath, 'utf8')).code, '654321');
});
