import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Exercise the actual frozen worker copied by Electron Packager, before publication.
export async function testPackagedBusiness(resources, version) {
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await listener[Symbol.asyncDispose]();

  const profile = await mkdtemp(path.join(tmpdir(), 'voicestudio-worker-'));
  const secret = randomBytes(32).toString('hex');
  const child = spawn(path.join(resources, 'business', 'voicestudio-business.exe'), [], {
    cwd: resources, windowsHide: true, stdio: ['pipe', 'inherit', 'inherit'],
    env: {
      SYSTEMROOT: process.env.SYSTEMROOT, WINDIR: process.env.WINDIR, PATH: process.env.PATH,
      USERPROFILE: profile, APPDATA: profile, LOCALAPPDATA: profile, TEMP: profile, TMP: profile,
      HF_HUB_OFFLINE: '1', PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1',
      OMNIVOICE_PORT: String(port), VOICESTUDIO_WORKER_SECRET: secret,
    },
  });
  const closed = new Promise(resolve => child.once('close', resolve));
  try {
    await once(child, 'spawn');
    const url = `http://127.0.0.1:${port}/health`;
    const deadline = Date.now() + 60_000;
    while (true) {
      if (child.exitCode !== null || child.signalCode) throw new Error(`Packaged worker exited before ready (${child.exitCode ?? child.signalCode})`);
      if (Date.now() >= deadline) throw new Error('Packaged worker did not become ready');
      try {
        const denied = await fetch(url, { signal: AbortSignal.timeout(1000) });
        assert.equal(denied.status, 403);
        break;
      } catch (error) {
        if (error.cause?.code !== 'ECONNREFUSED') throw error;
        await delay(250);
      }
    }
    const health = await fetch(url, { headers: { 'X-VoiceStudio-Worker': secret }, signal: AbortSignal.timeout(5000) });
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { service: 'voicestudio-business', status: 'ok', version });
  } finally {
    child.stdin.end();
    const timeout = setTimeout(() => child.kill(), 5000);
    await closed;
    clearTimeout(timeout);
    await rm(profile, { recursive: true, force: true });
  }
  assert.equal(child.exitCode, 0, 'Packaged worker must shut down on host disconnect');
  console.log(`Packaged VoiceStudio worker ${version}: authenticated health and clean shutdown passed.`);
}
