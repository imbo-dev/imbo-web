// The web workbench (DESIGN.md §13「网页工作台」, REQ-151) against the local test server, started with
// `crates/scripts/local-env.sh up alice:bob,alice:carol` and `web/app/tests/seed.sh`. The page is $IMBO_WEB, by default
// http://localhost:5190 (`npm run dev`). Signs alice in once, then looks at 1440, 1024 and 390 wide.
// Phase 1 (TC-716 frame and list): the rail, the list column, the "+" menu, the chat filters, the phone's bottom tabs.
// Prints PASS/FAIL per step, then any unexpected console errors. Codes are read from $L/server.log and never printed.
// usage: node web/app/tests/workbench.mjs <screenshot dir>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const base = process.env.IMBO_WEB ?? 'http://localhost:5190';
const L = '/tmp/imbo-t';
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const errors = [];
const checks = [];
const ok = (name, cond, detail = '') => {
  const line = `${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ')}` : ''}`;
  checks.push(line);
  console.log(line);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const codeLines = (email) => fs.readFileSync(`${L}/server.log`, 'utf8').split('\n').filter((l) => l.includes('mail-log-only code=') && l.endsWith(`email=${email}`));
async function codeFor(email, after) {
  for (let i = 0; i < 50; i++) {
    const lines = codeLines(email);
    if (lines.length > after) return lines.at(-1).match(/code=(\d+)/)[1];
    await wait(200);
  }
  throw new Error(`no code for ${email}`);
}
const step = async (id, fn) => {
  try {
    await fn();
  } catch (e) {
    ok(id, false, e.message.split('\n')[0]);
  }
};
const watch = (page) => {
  page.on('console', (m) => m.type() === 'error' && !/status of 401 /.test(m.text()) && errors.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
};

const browser = await chromium.launch();
const state = path.join(os.tmpdir(), `workbench-${process.pid}.json`);
try {
  // Sign in once at 1440; the other widths reuse the session.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    watch(page);
    await page.goto(base + '/login');
    const before = codeLines('alice@imbo.test').length;
    await page.getByLabel('Email').fill('alice@imbo.test');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText('Check your email').waitFor();
    await page.keyboard.type(await codeFor('alice@imbo.test', before));
    await page.waitForURL('**/chats');
    await ctx.storageState({ path: state });
    await ctx.close();
  }
  const open = async (width, height, url = '/chats') => {
    const ctx = await browser.newContext({ viewport: { width, height }, storageState: state });
    const page = await ctx.newPage();
    watch(page);
    await page.goto(base + url);
    return { ctx, page };
  };
  const list = (page) => page.getByRole('navigation', { name: 'Chats' });
  const sections = (page) => page.getByRole('navigation', { name: 'Sections' });

  // ── TC-716 · frame and list at 1440 ──
  {
    const { ctx, page } = await open(1440, 900);
    await list(page).getByRole('link').first().waitFor();
    await step('TC-716 #1 rail: mark, three sections, the current one marked, account menu at its foot', async () => {
      const rail = sections(page);
      const box = await rail.boundingBox();
      const names = await rail.getByRole('link').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? e.textContent).replace(/,.*/, '').trim()));
      const current = await rail.locator('[aria-current=page]').textContent();
      const menu = await rail.getByRole('button', { name: 'Account menu' }).boundingBox();
      ok('TC-716 #1 rail: mark, three sections, the current one marked, account menu at its foot',
        box.x === 0 && Math.round(box.width) === 72 && names[0] === 'Imbo' && names.slice(1, 4).join() === 'Chats,Sessions,Contacts' && current.includes('Chats') && menu.y > 900 - 80,
        `x ${box.x} w ${box.width} ${names.join('|')} current ${current} menu y ${menu?.y}`);
    });
    await step('TC-716 #2 list column 320 wide with its title and the + menu', async () => {
      const col = page.getByRole('region', { name: 'Chats' });
      const b = await col.boundingBox();
      await page.getByRole('button', { name: 'New' }).click();
      const items = await page.getByRole('menuitem').allTextContents();
      await page.keyboard.press('Escape');
      ok('TC-716 #2 list column 320 wide with its title and the + menu', Math.round(b.x) === 72 && Math.round(b.width) === 320 && items.join() === 'New group,Find a group,Add contact', `x ${b.x} w ${b.width} menu ${items.join('|')}`);
    });
    await step('TC-716 #3 filters: Unread keeps the unread chats, Groups keeps the groups, All brings back every chat', async () => {
      const titles = () => list(page).getByRole('link').evaluateAll((els) => els.map((e) => e.querySelector('span.truncate')?.firstChild?.textContent));
      const all = await titles();
      await page.getByRole('button', { name: 'Groups' }).click();
      const groups = await titles();
      const pressed = await page.getByRole('button', { name: 'Groups' }).getAttribute('aria-pressed');
      await page.getByRole('button', { name: /^Unread/ }).click();
      const unread = await list(page).getByRole('link').count();
      const empty = await page.getByRole('status').filter({ hasText: /No unread chats/ }).count();
      await page.getByRole('button', { name: 'All' }).click();
      const back = await titles();
      ok('TC-716 #3 filters: Unread keeps the unread chats, Groups keeps the groups, All brings back every chat',
        groups.length === 1 && groups[0] === 'release-team' && pressed === 'true' && (unread > 0 || empty === 1) && back.join() === all.join(), `all ${all.join('|')} groups ${groups.join('|')} unread ${unread}/${empty}`);
    });
    await step('TC-716 #4 rows: two lines, 40 px avatar, sender before the last message', async () => {
      const row = list(page).getByRole('link', { name: /^bob/ }).first();
      const av = await row.locator('[aria-hidden=true]').first().boundingBox();
      const second = await row.locator('span.text-caption').first().textContent();
      ok('TC-716 #4 rows: two lines, 40 px avatar, sender before the last message', Math.round(av.width) === 40 && /^(You|App|Web|Terminal|orders-api|checkout): /.test(second), `${av.width} "${second}"`);
    });
    await step('TC-716 #5 keyboard reaches the rail sections and the list in order', async () => {
      await page.reload();
      await list(page).getByRole('link').first().waitFor();
      await page.keyboard.press('Tab');
      const seen = [];
      for (let i = 0; i < 4; i++) {
        seen.push(await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').replace(/,.*/, '').trim()));
        await page.keyboard.press('Tab');
      }
      ok('TC-716 #5 keyboard reaches the rail sections and the list in order', seen.join() === 'Imbo,Chats,Sessions,Contacts', seen.join('|'));
    });
    await page.screenshot({ path: `${out}/1440-chats.png` });
    await list(page).getByRole('link', { name: /^bob/ }).first().click();
    await page.getByRole('heading', { level: 1, name: 'bob' }).waitFor();
    await page.screenshot({ path: `${out}/1440-chat.png` });
    await ctx.close();
  }

  // ── 1024: same two columns ──
  {
    const { ctx, page } = await open(1024, 768, '/sessions');
    await page.getByRole('navigation', { name: 'My sessions' }).getByRole('link').first().waitFor();
    await step('TC-716 #6 1024: rail and list column, sessions current', async () => {
      const rail = await sections(page).boundingBox();
      const current = await sections(page).locator('[aria-current=page]').textContent();
      ok('TC-716 #6 1024: rail and list column, sessions current', Math.round(rail.width) === 72 && current.trim().startsWith('Sessions'), `${rail.width} ${current}`);
    });
    await page.screenshot({ path: `${out}/1024-sessions.png` });
    await page.goto(base + '/account');
    await page.getByRole('heading', { name: 'Account' }).first().waitFor();
    await step('TC-716 #7 the account page has no list column', async () => {
      ok('TC-716 #7 the account page has no list column', (await page.getByRole('region', { name: /^(Chats|Sessions|Contacts)$/ }).count()) === 0);
    });
    await page.screenshot({ path: `${out}/1024-account.png` });
    await ctx.close();
  }

  // ── 390: bottom tabs ──
  {
    const { ctx, page } = await open(390, 844);
    await list(page).getByRole('link').first().waitFor();
    await step('TC-716 #8 phone: no rail, four tabs along the bottom', async () => {
      const tabs = sections(page);
      const b = await tabs.boundingBox();
      const names = await tabs.getByRole('link').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? e.textContent).replace(/,.*/, '').trim()));
      ok('TC-716 #8 phone: no rail, four tabs along the bottom', Math.abs(b.y + b.height - 844) < 1 && names.join() === 'Chats,Sessions,Contacts,Account', `${b.y}+${b.height} ${names.join('|')}`);
    });
    await page.screenshot({ path: `${out}/390-chats.png` });
    await list(page).getByRole('link', { name: /^bob/ }).first().click();
    await page.getByRole('heading', { level: 1, name: 'bob' }).waitFor();
    await step('TC-716 #9 phone: opening a chat hides the tabs; back returns to the list with them', async () => {
      const hidden = (await sections(page).count()) === 0;
      await page.getByRole('link', { name: 'Back to chats' }).click();
      await list(page).waitFor();
      ok('TC-716 #9 phone: opening a chat hides the tabs; back returns to the list with them', hidden && (await sections(page).count()) === 1);
    });
    await page.goto(base + '/account');
    await page.getByRole('heading', { name: 'Account' }).first().waitFor();
    await page.screenshot({ path: `${out}/390-account.png` });
    await ctx.close();
  }
} finally {
  await browser.close();
  fs.rmSync(state, { force: true });
}
console.log(`\n${checks.filter((c) => c.startsWith('PASS')).length}/${checks.length} passed`);
for (const e of errors) console.log(e);
process.exit(checks.every((c) => c.startsWith('PASS')) ? 0 : 1);
