import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import update from '../desktop/update.cjs';
import { newApk } from '../src/client/controls.js';

const body = Buffer.alloc(300000, 'new version'), sha = createHash('sha256').update(body).digest('hex');
const github = (over = {}, file = body) => async (url) => {
  if (url.endsWith('/latest')) return Response.json({ tag_name: 'v1.10.0', assets: [{ name: 'Jungle-Drop-Mayhem.AppImage', url: 'https://api.github.com/asset', size: body.length, digest: `sha256:${sha}` }, { name: 'Jungle-Drop-Mayhem-Setup.exe', url: 'https://api.github.com/setup', size: 5, digest: 'sha256:00' }], ...over });
  return new Response(file);
};
const good = github(), down = async () => new Response('', { status: 503 });

test('finds a newer version, and only a newer one', async () => {
  assert.ok(update.newer('1.10.0', '1.9.9')); assert.ok(!update.newer('0.8.0', '0.8.0')); assert.ok(!update.newer('0.7.9', '0.8.0'));
  assert.equal((await update.check('1.9.0', good, 'linux')).version, '1.10.0'); assert.equal(await update.check('1.10.0', good), null); assert.equal(await update.check('2.0.0', good), null);
  await assert.rejects(update.check('1.0.0', down), /later/); await assert.rejects(update.check('1.0.0', async () => { throw new Error('x'); }), /internet/);
  await assert.rejects(update.check('1.0.0', github({ assets: [] })), /few minutes/);
});

test('replaces the game only with a complete, undamaged file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-')), target = path.join(dir, 'game'); fs.writeFileSync(target, 'old');
  const found = await update.check('1.0.0', good, 'linux');
  await assert.rejects(update.download(found, target, undefined, github({}, body.subarray(9))), /damaged/);
  await assert.rejects(update.download(found, target, undefined, down), /later/);
  assert.equal(fs.readFileSync(target, 'utf8'), 'old'); assert.deepEqual(fs.readdirSync(dir), ['game']);
  let last = 0; await update.download(found, target, (f) => { last = f; }, good);
  assert.ok(fs.readFileSync(target).equals(body)); assert.equal(last, 1); assert.ok(fs.statSync(target).mode & 0o100); assert.deepEqual(fs.readdirSync(dir), ['game']);
  fs.rmSync(dir, { recursive: true });
});

test('Windows gets the installer', async () => { assert.equal((await update.check('1.9.0', good, 'win32')).url, 'https://api.github.com/setup'); });

test('the phone app reads its newest version from the download repository', async () => {
  const hub = (message) => async (url) => Response.json(url.includes('commits') ? [{ commit: { message } }] : { size: 172728 });
  assert.deepEqual(await newApk('0.9.9', hub('Jungle Drop Mayhem 0.10.0')), { version: '0.10.0', size: 172728 });
  assert.deepEqual(await newApk('0.10.0', hub('Jungle Drop Mayhem 0.10.0')), {}); assert.deepEqual(await newApk('0.10.0', hub('New icon')), {});
  assert.match((await newApk('0.1.0', down)).error, /later/); assert.match((await newApk('0.1.0', async () => { throw new Error('x'); })).error, /internet/);
});
