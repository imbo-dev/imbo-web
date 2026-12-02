// TC-717~TC-719 (docs/TEST.md): a picture alone in its own shape, and videos with and without a cover, on the web page
// against the local test server (REQ-153, RULE-020, RULE-021). Setup is the TCs' 前置; the page must be
// http://localhost:5190 (`npm run dev`) and the files in ~/.cache/imbo-test/media. Runs in Playwright's own Chromium,
// which plays the webm and so can take a frame of it.
// Prints PASS/FAIL per step, then any console errors the steps don't expect. Codes are read from $L/server.log and never
// printed.
// usage: node web/app/tests/frames.mjs <screenshot dir>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const base = 'http://localhost:5190';
const api = 'http://127.0.0.1:18080';
const L = '/tmp/imbo-t';
const MEDIA = `${os.homedir()}/.cache/imbo-test/media`;
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const checks = [];
const ok = (name, cond, detail = '') => {
  const line = `${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ')}` : ''}`;
  checks.push(line);
  console.log(line);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const token = (who) => fs.readFileSync(`${L}/${who}/credentials`, 'utf8').match(/^token = "(.*)"/m)[1];
const asBob = (path, init = {}) => fetch(`${api}${path}`, { ...init, headers: { authorization: `Bearer ${token('bob')}`, ...init.headers } });

// 前置: bob sends alice each file in a message of its own, uploaded from his computer (API-026, API-015).
const NAMES = ['T717-tall.png', 'T717-wide.png', 'T717-strip.png', 'T717-pole.png', 'T531-big.jpg', 'T532-clip.webm'];
const id = {};
const size = {};
for (const name of NAMES) {
  const data = fs.readFileSync(`${MEDIA}/${name}`);
  const r = await asBob('/v1/files', {
    method: 'POST',
    body: data,
    headers: { 'content-type': 'application/octet-stream', 'imbo-file-name': name, 'imbo-file-sha256': createHash('sha256').update(data).digest('hex') },
  });
  const { file } = await r.json();
  id[name] = file.id;
  size[name] = file.width ? `${file.width}x${file.height}` : 'none';
}
for (const name of NAMES) {
  const sent = await asBob('/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ to: 'alice', body: `T717 ${name}`, client_msg_id: `T717 ${name}`, files: [id[name]] }),
  });
  if (!sent.ok) throw new Error(`bob's ${name}: ${sent.status}`);
}
/** The attachment of bob's latest message with `body` in his chat with alice, as the server keeps it. */
async function bobsCopy(body) {
  const { conversations } = await (await asBob('/v1/conversations')).json();
  const chat = conversations.find((c) => c.peer?.name === 'alice');
  const { messages } = await (await asBob(`/v1/conversations/${chat.id}/messages`)).json();
  return messages.filter((m) => m.body === body).at(-1)?.files?.[0];
}

const codeLines = (email) => fs.readFileSync(`${L}/server.log`, 'utf8').split('\n').filter((l) => l.includes('mail-log-only code=') && l.endsWith(`email=${email}`));
async function codeFor(email, after) {
  for (let i = 0; i < 50; i++) {
    const lines = codeLines(email);
    if (lines.length > after) return lines.at(-1).match(/code=(\d+)/)[1];
    await wait(200);
  }
  throw new Error(`no code for ${email}`);
}

let current = 'login';
const consoleErrors = [];
// TC-719 #1 answers the cover upload with 404 on purpose.
const expected = { login: /status of 401 /, 'TC-719 #1': /status of 404 / };
const browser = await chromium.launch();
const step = async (name, fn) => {
  current = name;
  try {
    await fn();
  } catch (e) {
    ok(name, false, e.message.split('\n')[0]);
  }
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push([current, m.text()]));
  page.on('pageerror', (e) => consoleErrors.push([current, `pageerror: ${e.message}`]));
  await page.goto(base + '/login');
  const before = codeLines('alice@imbo.test').length;
  await page.getByLabel('Email').fill('alice@imbo.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Check your email').waitFor();
  await page.keyboard.type(await codeFor('alice@imbo.test', before));
  await page.waitForURL('**/chats');
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const t = (name) => page.getByTestId(name);
  const openChat = async () => {
    await page.goto(base + '/chats');
    await page.getByRole('navigation', { name: 'Chats' }).getByRole('link', { name: /^bob/ }).first().click();
    await page.locator('main article', { hasText: 'T717 ' }).first().waitFor();
  };
  const box = async (l) => {
    const b = await l.boundingBox();
    return `${Math.round(b.width)}x${Math.round(b.height)}`;
  };
  // Pictures arrive 2 s late, so the boxes can be measured before them.
  const late = async (route) => {
    if (route.request().method() === 'GET') await wait(2000);
    await route.continue();
  };

  await step('TC-717 #1', async () => {
    await page.route('**/v1/files/*', late);
    await openChat();
    const frames = {};
    for (const name of ['T717-tall.png', 'T717-wide.png']) {
      const frame = t(`file-frame-${id[name]}`);
      await frame.waitFor();
      frames[name] = await box(frame);
    }
    await shot('tc717-1a');
    const thumbs = {};
    for (const name of ['T717-tall.png', 'T717-wide.png']) {
      const thumb = t(`file-thumb-${id[name]}`);
      await thumb.waitFor({ timeout: 15_000 });
      await thumb.locator('img').evaluate((img) => img.decode());
      thumbs[name] = await box(thumb);
    }
    await page.unroute('**/v1/files/*', late);
    await shot('tc717-1b');
    ok(
      "TC-717 #1 the server's sizes; before the pictures arrive, the tall one's box is 192x320 and the wide one's 256x171, and they stay so",
      size['T717-tall.png'] === '600x1000' && size['T717-wide.png'] === '1200x800' &&
        frames['T717-tall.png'] === '192x320' && frames['T717-wide.png'] === '256x171' &&
        thumbs['T717-tall.png'] === frames['T717-tall.png'] && thumbs['T717-wide.png'] === frames['T717-wide.png'],
      `sizes ${JSON.stringify(size)}; before ${JSON.stringify(frames)}; after ${JSON.stringify(thumbs)}`,
    );
  });

  await step('TC-717 #2', async () => {
    const look = async (name) => {
      const thumb = t(`file-thumb-${id[name]}`);
      await thumb.waitFor({ timeout: 15_000 });
      await thumb.scrollIntoViewIfNeeded();
      const fit = await thumb.locator('img').evaluate((img) => `${getComputedStyle(img).objectFit} ${getComputedStyle(img).objectPosition}`);
      return { box: await box(thumb), fit };
    };
    const strip = await look('T717-strip.png');
    const pole = await look('T717-pole.png');
    await shot('tc717-2');
    ok(
      'TC-717 #2 past 2:1 and 1:2: the strip in a 256x128 box, the pole in a 160x320 one, each cropped about its middle',
      strip.box === '256x128' && pole.box === '160x320' && [strip, pole].every((x) => x.fit === 'cover 50% 50%'),
      `strip ${JSON.stringify(strip)}, pole ${JSON.stringify(pole)}`,
    );
  });

  await step('TC-717 #3', async () => {
    // Over 10 MB: the box, with Load image in it, before anything is fetched.
    const frame = t(`file-frame-${id['T531-big.jpg']}`);
    await frame.scrollIntoViewIfNeeded();
    const before = await box(frame);
    const inside = await frame.getByTestId(`file-load-${id['T531-big.jpg']}`).innerText();
    await t(`file-load-${id['T531-big.jpg']}`).click();
    const thumb = t(`file-thumb-${id['T531-big.jpg']}`);
    await thumb.waitFor({ timeout: 30_000 });
    const after = await box(thumb);
    await shot('tc717-3');
    ok('TC-717 #3 the big one: a 256x192 box with Load image in it, the same box once loaded', before === '256x192' && inside === 'Load image' && after === before, `before ${before} "${inside}", after ${after}`);
  });

  await step('TC-717 #4', async () => {
    // A server from before ADR-077 sends no sizes.
    const old = async (route) => {
      const r = await route.fetch();
      const body = await r.json();
      for (const m of body.messages ?? []) for (const f of m.files ?? []) delete f.width, delete f.height, delete f.cover;
      await route.fulfill({ response: r, json: body });
    };
    await page.route('**/v1/conversations/*/messages*', old);
    await page.reload();
    await page.locator('main article', { hasText: 'T717 ' }).first().waitFor();
    const thumb = t(`file-thumb-${id['T717-tall.png']}`);
    await thumb.waitFor({ timeout: 15_000 });
    await thumb.scrollIntoViewIfNeeded();
    const tall = await box(thumb);
    const load = await page.locator(`li:has([data-testid="file-load-${id['T531-big.jpg']}"])`).evaluate((li) => li.textContent.includes('T531-big.jpg'));
    const card = await t(`file-frame-${id['T531-big.jpg']}`).count();
    await shot('tc717-4');
    await page.unroute('**/v1/conversations/*/messages*', old);
    ok('TC-717 #4 no sizes from the server: the tall one in a 4:3 box, 256x192; the big one a card with Load image', tall === '256x192' && load && card === 0, `tall ${tall}, big one's card ${load}, its box ${card}`);
  });

  await step('TC-718 #1', async () => {
    await page.reload();
    const play = t(`file-video-${id['T532-clip.webm']}`);
    await play.waitFor();
    await play.scrollIntoViewIfNeeded();
    const b = await box(play);
    const cover = await page.locator(`li:has([data-testid="file-video-${id['T532-clip.webm']}"]) img`).count();
    await shot('tc718-1');
    ok("TC-718 #1 bob's video from his computer has no cover: a card with a 40x40 play button, no picture", b === '40x40' && cover === 0, `play button ${b}, pictures ${cover}`);
  });

  // Attaches `name` in alice's chat with bob and sends it with `body`; the message's attachment once it's in the chat.
  const sendVideo = async (name, body) => {
    await page.locator('input[type=file][multiple]').setInputFiles(`${MEDIA}/${name}`);
    const text = page.getByRole('textbox', { name: 'Message bob' });
    await text.fill(body);
    await text.press('Enter');
    await page.locator('main article[data-message]', { hasText: body }).waitFor({ timeout: 30_000 });
    return bobsCopy(body);
  };

  await step('TC-718 #2', async () => {
    const covers = [];
    const watch = (r) => r.url().endsWith('/cover') && r.request().method() === 'PUT' && covers.push(r);
    page.on('response', watch);
    const sent = await sendVideo('T532-clip.webm', 'T718 with a cover');
    page.off('response', watch);
    const answer = covers[0] && { status: covers[0].status(), body: await covers[0].json() };
    const row = page.locator('main article[data-message]', { hasText: 'T718 with a cover' });
    const play = row.getByTestId(`file-video-${sent.id}`);
    await play.locator('img').waitFor({ timeout: 15_000 });
    await play.locator('img').evaluate((img) => img.decode());
    const b = await box(play);
    const shown = await play.locator('img').evaluate((img) => img.naturalWidth);
    await shot('tc718-2');
    ok(
      'TC-718 #2 a webm sent from the page: its cover goes up (200, 640x360) before the message; the message carries it and shows it 256x144 with a play button',
      answer?.status === 200 && answer.body.width === 640 && answer.body.height === 360 && sent.cover?.width === 640 && sent.cover?.height === 360 && b === '256x144' && shown > 0,
      `cover upload ${JSON.stringify(answer)}; attachment's cover ${JSON.stringify(sent.cover)}; box ${b}, picture ${shown} px wide`,
    );
  });

  await step('TC-718 #3', async () => {
    const row = page.locator('main article[data-message]', { hasText: 'T718 with a cover' });
    await row.getByRole('button', { name: 'Play T532-clip.webm' }).click();
    const video = t('file-viewer-video');
    await video.waitFor({ timeout: 20_000 });
    await wait(1500);
    const at = await video.evaluate((v) => v.currentTime);
    await shot('tc718-3');
    await t('file-viewer-close').click();
    await t('file-viewer').waitFor({ state: 'detached' });
    ok('TC-718 #3 its cover plays it: downloaded, then playing', at > 0.5, `after 1.5 s at ${at.toFixed(2)} s`);
  });

  await step('TC-719 #1', async () => {
    // A server from before API-094.
    const gone = (route) => route.fulfill({ status: 404, contentType: 'application/problem+json', body: JSON.stringify({ type: '/errors/not-found', title: 'Not Found', status: 404 }) });
    await page.route('**/v1/files/*/cover', gone);
    const sent = await sendVideo('T532-clip.webm', 'T719 old server');
    await page.unroute('**/v1/files/*/cover', gone);
    const row = page.locator('main article[data-message]', { hasText: 'T719 old server' });
    const b = await box(row.getByTestId(`file-video-${sent.id}`));
    const failed = await row.getByText(/Not sent/).count();
    await shot('tc719-1');
    ok("TC-719 #1 the cover upload answered 404: the message goes all the same, the video a card with a play button, nothing said", !!sent && !sent.cover && b === '40x40' && failed === 0, `attachment ${JSON.stringify(sent)}; play button ${b}; Not sent ${failed}`);
  });

  await step('TC-719 #2', async () => {
    // ProRes: the browser can't play it, so there is no frame to take and no cover to upload.
    const covers = [];
    const watch = (r) => r.url().endsWith('/cover') && covers.push(r.method());
    page.on('request', watch);
    const sent = await sendVideo('T533-prores.mov', 'T719 no frame');
    page.off('request', watch);
    const row = page.locator('main article[data-message]', { hasText: 'T719 no frame' });
    const b = await box(row.getByTestId(`file-video-${sent.id}`));
    await shot('tc719-2');
    ok("TC-719 #2 a video the browser can't play: sent without a cover, a card with a play button", !!sent && !sent.cover && covers.length === 0 && b === '40x40', `attachment ${JSON.stringify(sent)}; cover requests ${covers.length}; play button ${b}`);
  });
} finally {
  await browser.close();
}
const unexpected = consoleErrors.filter(([at, text]) => !expected[at]?.test(text));
for (const [at, text] of unexpected) console.log(`console error during ${at}: ${text}`);
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`${failed} failed, ${unexpected.length} unexpected console errors`);
process.exit(failed || unexpected.length ? 1 : 0);
