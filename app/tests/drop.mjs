// TC-638 (docs/TEST.md): files dragged onto the page while a chat or a session is open — the text box lights up, dropping
// them anywhere attaches them like picked ones, a drag of text is left alone (REQ-105, FLOW-WEB-CHAT S3, FLOW-WEB-SEND S3),
// against the local test server. Setup is §3「网页红点、消息来源与粘贴附件」; the page must be http://localhost:5190
// (`npm run dev`). Prints PASS/FAIL per step, then any console errors the steps don't expect. Codes are read from
// $L/server.log and never printed.
// usage: node web/app/tests/drop.mjs <screenshot dir>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import zlib from 'node:zlib';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const crates = new URL('../../../crates/', import.meta.url).pathname;
const base = 'http://localhost:5190';
const L = '/tmp/imbo-t';
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const checks = [];
const errors = [];
const ok = (name, cond, detail = '') => checks.push(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ')}` : ''}`);
const sh = (cmd, env = {}) =>
  execFileSync('sh', ['-c', `. ${crates}scripts/local-env.sh; ${cmd}`], { encoding: 'utf8', env: { ...process.env, ...env } }).replace(/\x1b\[[0-9;]*m/g, '');
const as = (who, args) => sh(`IMBO_HOME=$L/${who} "$IMBO" ${args}`);
const CHECKOUT = '55555555-aaaa-bbbb-cccc-0000000a0001';
const asSession = (who, id, tool, args) => sh(`python3 $M $L/${who} ${tool} "$ARGS" --session claude-code:${id}`, { ARGS: JSON.stringify(args) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, good, ms = 15_000) {
  const end = Date.now() + ms;
  let v;
  do {
    v = await fn();
    if (good(v)) return v;
    await wait(500);
  } while (Date.now() < end);
  return v;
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
// t638.png is a 400×300 PNG; the other two a few KB, as TC-638 names them.
function png(w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([x % 256, y % 256, 160], y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PNG = png(400, 300).toString('base64');
const file = (name) =>
  name.endsWith('.png')
    ? { name, type: 'image/png', b64: PNG }
    : { name, type: name.endsWith('.pdf') ? 'application/pdf' : 'text/plain', b64: Buffer.from(`${name}\n`.repeat(200)).toString('base64') };

const browser = await chromium.launch();
const step = async (id, fn) => {
  try {
    await fn();
  } catch (e) {
    ok(id, false, e.message.split('\n')[0]);
  }
};

try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' })).newPage();
  // Expected: the 401 of /v1/me before signing in.
  page.on('console', (m) => m.type() === 'error' && !/status of 401 /.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(base + '/login');
  const before = codeLines('alice@imbo.test').length;
  await page.getByLabel('Email').fill('alice@imbo.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Check your email').waitFor();
  await page.keyboard.type(await codeFor('alice@imbo.test', before));
  await page.waitForURL('**/chats');

  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const box = () => page.locator('main textarea');
  const article = (text) => page.locator('main article', { hasText: text });
  const hint = () => page.getByRole('status').filter({ hasText: 'Drop to attach' });
  const chips = () => page.getByRole('list', { name: 'Attached files' }).getByRole('listitem');
  // A picture shows as a thumbnail whose name and upload state are in its alt text.
  const chipText = () => chips().evaluateAll((l) => l.map((li) => (li.innerText.trim() || li.querySelector('img')?.alt || '').replace(/\s+/g, ' ')));
  const uploaded = () => until(chipText, (l) => l.length > 0 && l.every((t) => !t.includes('Uploading')), 20_000);
  /** The text box's outline as drawn now: lit means the focus ring is on. Steps that read it take the caret out first. */
  const lit = () => page.locator('main .is-field:has(textarea.composer)').evaluate((e) => getComputedStyle(e).outlineStyle !== 'none' && parseFloat(getComputedStyle(e).outlineWidth) > 0);
  const blur = () => box().evaluate((e) => e.blur());
  /**
   * Drag events the way the browser fires them for something dragged in from outside: `type` on the element at `at`
   * (a CSS selector), carrying these files or this text. Returns whether the page took the event (preventDefault).
   */
  const drag = (type, at, files, text) =>
    page.evaluate(
      ([type, at, files, text]) => {
        const dt = new DataTransfer();
        for (const f of files) dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type }));
        if (text !== undefined) dt.setData('text/plain', text);
        const e = new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true });
        document.querySelector(at).dispatchEvent(e);
        return e.defaultPrevented;
      },
      [type, at, files, text]
    );
  const openChat = async (name) => {
    await page.goto(base + '/chats');
    await page.getByRole('navigation', { name: 'Chats' }).getByRole('link', { name: new RegExp(`^${name}`) }).first().click();
    await box().waitFor();
    await page.locator('main article').first().waitFor();
  };

  await step('1', async () => {
    await openChat('bob');
    await blur();
    const before = await lit();
    await drag('dragenter', 'main', [file('t638.png')]);
    const took = await drag('dragover', 'main', [file('t638.png')]);
    await hint().waitFor({ timeout: 3000 });
    const on = await lit();
    await shot('01-dragging');
    ok('1 dragging t638.png over the chat: the box lights up, Drop to attach shows, the page keeps the file', !before && on && took, `lit before ${before}, while dragging ${on}; dragover taken ${took}`);
  });
  await step('2', async () => {
    await drag('drop', 'main article', [file('t638.png')]);
    const c = await until(chipText, (l) => l.length === 1);
    const gone = (await hint().count()) === 0;
    const focused = await box().evaluate((e) => document.activeElement === e);
    ok('2 dropped on the messages: t638.png waits to go, the hint is gone, the caret is in the box', c.length === 1 && c[0].startsWith('t638.png') && gone && focused, `${c.join(' | ')} | hint gone ${gone} | focused ${focused}`);
  });
  await step('3', async () => {
    await uploaded();
    await box().press('Enter');
    await article('t638.png').last().locator('time').waitFor({ timeout: 15_000 });
    const inbox = await until(() => as('bob', 'inbox'), (t) => t.includes('t638.png'));
    const line = inbox.split('\n').find((l) => l.includes('file') && l.includes('t638.png'));
    ok("3 sent with t638.png; bob's imbo inbox lists it with file t638.png", !!line, line?.trim() ?? inbox.split('\n')[0]);
  });
  await step('4', async () => {
    await blur();
    await drag('dragenter', 'main', [], 'T638 text');
    const took = await drag('dragover', 'main', [], 'T638 text');
    await wait(300);
    const shown = await hint().count();
    const on = await lit();
    await drag('dragleave', 'main', [], 'T638 text');
    ok('4 dragging text: the box stays as it was, no hint, left to the browser', !shown && !on && !took, `hint ${shown}; lit ${on}; dragover taken ${took}`);
  });
  await step('5', async () => {
    const two = [file('t638-a.txt'), file('t638-b.pdf')];
    await drag('dragenter', 'nav', two);
    await drag('dragover', 'nav', two);
    await drag('drop', 'nav', two);
    const c = await until(chipText, (l) => l.length === 2);
    ok('5 two files dropped on the chat list: both wait to go', c.length === 2 && c.some((t) => t.startsWith('t638-a.txt')) && c.some((t) => t.startsWith('t638-b.pdf')), c.join(' | '));
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: /^Remove t638-/ }).first().click();
  });
  await step('6', async () => {
    await blur();
    await drag('dragenter', 'main', [file('t638.png')]);
    await hint().waitFor({ timeout: 3000 });
    await drag('dragleave', 'html', [file('t638.png')]);
    await wait(300);
    const shown = await hint().count();
    const on = await lit();
    ok('6 dragged in then out of the window: the hint and the lit box go away', !shown && !on, `hint ${shown}; lit ${on}`);
  });
  await step('7', async () => {
    await page.goto(base + '/sessions');
    await page.getByRole('navigation', { name: 'My sessions' }).getByRole('link').filter({ hasText: 'checkout' }).first().click();
    await box().waitFor();
    await drag('dragenter', 'main', [file('t638.png')]);
    await drag('dragover', 'main', [file('t638.png')]);
    await drag('drop', 'main', [file('t638.png')]);
    await uploaded();
    await box().press('Enter');
    await article('t638.png').last().locator('time').waitFor({ timeout: 15_000 });
    const got = asSession('alice', CHECKOUT, 'inbox', {});
    as('alice', `dev fake-session ${CHECKOUT} --title checkout`);
    ok("7 dropped on checkout's page and sent: checkout's inbox lists it with 1 file", got.includes('t638.png') && got.includes('Attachments (1)'), got.split('\n').filter((l) => /t638|Attachments/.test(l)).join(' / '));
  });
} finally {
  await browser.close();
}
console.log(checks.join('\n'));
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : '\nno console errors');
