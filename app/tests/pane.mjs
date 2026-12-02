// TC-714 and TC-715 (docs/TEST.md): the chat's Details column and the picture viewer that pages through a chat's pictures,
// against the local test server (`crates/scripts/local-env.sh up alice:bob,alice:carol`, then web/app/tests/seed.sh); the
// page is $IMBO_WEB, by default http://localhost:5190, and the files in ~/.cache/imbo-test/media. Sets up the rest of the
// 前置 itself: bob sends alice T580-a.png, T580-b.png and T580-c.png, one message each.
// Prints PASS/FAIL per step, then any console errors the steps don't expect. Codes are read from $L/server.log and never
// printed.
// usage: [IMBO_WEB=http://localhost:5194] node web/app/tests/pane.mjs <screenshot dir>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const base = process.env.IMBO_WEB ?? 'http://localhost:5190';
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

// 前置: three pictures from bob, one message each (two or more in one message are a grid, TC-565).
const PICTURES = ['T580-a.png', 'T580-b.png', 'T580-c.png'];
const id = {};
for (const name of PICTURES) {
  const data = fs.readFileSync(`${MEDIA}/${name}`);
  const r = await fetch(`${api}/v1/files`, {
    method: 'POST',
    body: data,
    headers: {
      authorization: `Bearer ${token('bob')}`,
      'content-type': 'application/octet-stream',
      'imbo-file-name': name,
      'imbo-file-sha256': createHash('sha256').update(data).digest('hex'),
    },
  });
  id[name] = (await r.json()).file.id;
  const sent = await fetch(`${api}/v1/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token('bob')}`, 'content-type': 'application/json' },
    body: JSON.stringify({ to: 'alice', body: `TPANE ${name}`, client_msg_id: `TPANE ${name}`, files: [id[name]] }),
  });
  if (!sent.ok) throw new Error(`bob's ${name}: ${sent.status}`);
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
const browser = await chromium.launch();
const step = async (name, fn) => {
  current = name;
  try {
    await fn();
  } catch (e) {
    ok(name, false, e.message.split('\n')[0]);
  }
};
const rect = async (l) => {
  const b = await l.boundingBox();
  return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.x + b.width) };
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/status of 401 /.test(m.text()) && consoleErrors.push([current, m.text()]));
  page.on('pageerror', (e) => consoleErrors.push([current, `pageerror: ${e.message}`]));
  await page.goto(base + '/login');
  const before = codeLines('alice@imbo.test').length;
  await page.getByLabel('Email').fill('alice@imbo.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Check your email').waitFor();
  await page.keyboard.type(await codeFor('alice@imbo.test', before));
  await page.waitForURL('**/chats');
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const details = () => page.getByRole('complementary', { name: 'Details' });
  const toggle = () => page.getByRole('main').getByRole('button', { name: 'Details', exact: true });
  const composer = () => page.locator('textarea.composer');
  const openChat = async (name) => {
    await page.getByRole('navigation', { name: 'Chats' }).getByRole('link', { name: new RegExp(`^${name}`) }).first().click();
    await composer().waitFor();
    await page.locator('main article[data-message]').first().waitFor();
  };

  // ── TC-714: the Details column ──
  await step('TC-714 #1', async () => {
    await openChat('bob');
    await details().waitFor();
    const r = await rect(details());
    const pressed = await toggle().getAttribute('aria-pressed');
    const picker = await page.locator('main header').getByRole('button', { name: /^Sending to/ }).count();
    const line = (await page.getByRole('button', { name: "Sending to bob's inbox. Change" }).innerText()).trim();
    await shot('tcx1-1');
    ok("TC-714 #1 1440 wide, bob: the Details column along the right edge, 288 px wide; Details pressed; no recipient button in the header, the line over the text box reads To bob's inbox", r.r === 1440 && r.w === 288 && pressed === 'true' && picker === 0 && line === "To bob's inbox", `${JSON.stringify(r)} pressed ${pressed}, header picker ${picker}, line ${line}`);
  });
  await step('TC-714 #2', async () => {
    const send = details().getByRole('region', { name: 'Send to' }).or(details().locator('section', { has: page.getByRole('heading', { name: 'Send to' }) }));
    const rows = await send.getByRole('button').evaluateAll((bs) => bs.map((b) => `${b.innerText.split('\n')[0]}:${b.getAttribute('aria-pressed')}`));
    const ph0 = await composer().getAttribute('placeholder');
    await send.getByRole('button', { name: /orders-api/ }).click();
    await wait(300);
    const ph1 = await composer().getAttribute('placeholder');
    const now = await send.getByRole('button', { name: /orders-api/ }).getAttribute('aria-pressed');
    await shot('tcx1-2');
    await send.getByRole('button', { name: /inbox/ }).click();
    ok(
      "TC-714 #2 Send to: bob's inbox picked, then bob's sessions; picking orders-api moves the tick and the box's placeholder",
      rows[0] === "bob's inbox:true" && rows.some((x) => x.startsWith('orders-api:false')) && ph0 === "Message bob's inbox" && now === 'true' && ph1 !== ph0 && ph1.includes('orders-api'),
      `${rows.join(' | ')}; "${ph0}" → "${ph1}"`
    );
  });
  await step('TC-714 #3', async () => {
    const files = details().locator('section', { has: page.getByRole('heading', { name: 'Files' }) });
    const text = (await files.innerText()).replace(/\s+/g, ' ');
    const dl = await files.getByRole('link', { name: /^Download / }).evaluateAll((l) => l.map((a) => a.getAttribute('aria-label')));
    ok(
      'TC-714 #3 Files: the files in the messages loaded, newest first, each with Download, and the note From the messages loaded so far.',
      text.includes('From the messages loaded so far.') && dl[0] === 'Download T580-c.png' && dl.includes('Download orders-api-v2.3.md') && dl.indexOf('Download T580-c.png') < dl.indexOf('Download T580-a.png'),
      dl.join(' | ')
    );
  });
  await step('TC-714 #4', async () => {
    await toggle().click();
    await details().waitFor({ state: 'detached' });
    await page.reload();
    await composer().waitFor();
    await wait(500);
    const after = [await details().count(), await toggle().getAttribute('aria-pressed')];
    await shot('tcx1-4');
    await toggle().click();
    await details().waitFor();
    ok('TC-714 #4 Details off: the column goes; still off after a reload; on again', after[0] === 0 && after[1] === 'false', `after reload ${after}`);
  });
  await step('TC-714 #5', async () => {
    await openChat('release-team');
    const text = (await details().innerText()).replace(/\s+/g, ' ');
    const members = await details().getByRole('button', { expanded: false }).count();
    await shot('tcx1-5');
    ok('TC-714 #5 release-team: Members with alice, bob and carol, Your sessions in this group, Files, Group settings', /Members 3/.test(text) && ['alice', 'bob', 'carol', 'Your sessions in this group', 'Files', 'Group settings'].every((x) => text.includes(x)) && members >= 3, text.slice(0, 200));
  });
  await step('TC-714 #6', async () => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await wait(300);
    const column = await details().isVisible().catch(() => false);
    const header = await page.getByRole('main').getByRole('button', { name: 'Group details' }).isVisible();
    await page.getByRole('main').getByRole('button', { name: 'Group details' }).click();
    const drawer = page.getByRole('dialog', { name: 'release-team' });
    await drawer.waitFor();
    await shot('tcx1-6');
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 1440, height: 900 });
    ok('TC-714 #6 1024 wide: no column; Group details in the header opens the group drawer', !column && header, `column ${column}, header button ${header}`);
  });

  // ── TC-715: the picture viewer ──
  const viewer = () => page.getByTestId('file-viewer');
  // The heading reads the file's name, then where it is in the chat ("2 of 3").
  const title = async () => (await viewer().getByRole('heading').first().locator(':scope > :first-child').textContent())?.trim();
  const counter = async () => (await viewer().innerText()).match(/\b\d+ of \d+\b/)?.[0];
  await step('TC-715 #1', async () => {
    await openChat('bob');
    const thumb = page.getByTestId(`file-thumb-${id['T580-b.png']}`);
    await thumb.scrollIntoViewIfNeeded();
    await thumb.click();
    await viewer().waitFor();
    await wait(600);
    const t1 = await title();
    const c1 = await counter();
    await shot('tcx2-1');
    ok('TC-715 #1 T580-b.png opens: its name at the top and 2 of 3', t1 === 'T580-b.png' && c1 === '2 of 3', `${t1} ${c1}`);
  });
  await step('TC-715 #2', async () => {
    await page.keyboard.press('ArrowRight');
    await wait(400);
    const t2 = [await title(), await counter(), await viewer().getByRole('button', { name: 'Next' }).getAttribute('aria-disabled')];
    await page.keyboard.press('ArrowRight');
    await wait(300);
    const still = await title();
    await viewer().getByRole('button', { name: 'Previous' }).click();
    await viewer().getByRole('button', { name: 'Previous' }).click();
    await wait(400);
    const t3 = [await title(), await counter(), await viewer().getByRole('button', { name: 'Previous' }).getAttribute('aria-disabled')];
    await shot('tcx2-2');
    ok(
      'TC-715 #2 → T580-c.png, 3 of 3, Next unavailable, → again stays; Previous twice → T580-a.png, 1 of 3, Previous unavailable',
      t2.join() === 'T580-c.png,3 of 3,true' && still === 'T580-c.png' && t3.join() === 'T580-a.png,1 of 3,true',
      `${t2} / ${still} / ${t3}`
    );
  });
  await step('TC-715 #3', async () => {
    await page.keyboard.press('Escape');
    await viewer().waitFor({ state: 'detached' });
    await wait(300);
    const back = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    ok('TC-715 #3 Esc closes it, focus back on the T580-b.png thumbnail', back === `file-thumb-${id['T580-b.png']}`, back);
  });
  await step('TC-715 #4', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await composer().waitFor();
    const thumb = page.getByTestId(`file-thumb-${id['T580-a.png']}`);
    await thumb.scrollIntoViewIfNeeded();
    await thumb.click();
    await viewer().waitFor();
    await wait(600);
    const prev = await rect(viewer().getByRole('button', { name: 'Previous' }));
    const next = await rect(viewer().getByRole('button', { name: 'Next' }));
    const img = await rect(viewer().locator('img').first());
    await shot('tcx2-4');
    await page.keyboard.press('Escape');
    ok('TC-715 #4 390 wide: Previous and Next along the bottom, under the picture, inside the window', !!prev && !!next && prev.y > img.y + img.h - 1 && next.y > img.y + img.h - 1 && prev.x >= 0 && next.r <= 390, `${JSON.stringify({ prev, next, img })}`);
  });
} finally {
  await browser.close();
}
const unexpected = consoleErrors.map(([at, text]) => `${at}: ${text}`);
console.log(unexpected.length ? unexpected.join('\n') : 'no console errors');
console.log(`${checks.filter((c) => c.startsWith('FAIL')).length} failed, ${unexpected.length} unexpected console errors`);
