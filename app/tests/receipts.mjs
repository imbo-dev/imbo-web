// TC-730, TC-731 (docs/TEST.md): the read mark after the time of what I sent (RULE-041) — an empty ring, a ring filling
// up, a disc with a check — and the list it opens, in a group and in a direct chat, against the local test server.
// Setup is §3「网页已读标记」; the page must be http://localhost:5190 (`npm run dev`). TC-730 runs first, then TC-731 on
// the same data; give TC numbers to run only those. Prints PASS/FAIL per step, then any console errors the steps don't
// expect. Codes are read from $L/server.log and never printed. IMBO_TEST_HOME names another environment, as for
// crates/scripts/local-env.sh.
// usage: node web/app/tests/receipts.mjs <screenshot dir> [730 731]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const crates = new URL('../../../crates/', import.meta.url).pathname;
const base = 'http://localhost:5190';
const L = process.env.IMBO_TEST_HOME ?? '/tmp/imbo-t';
const [out, ...only] = process.argv.slice(2);
const runs = (tc) => !only.length || only.includes(String(tc));
fs.mkdirSync(out, { recursive: true });
const ok = (name, cond, detail = '') => console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ')}` : ''}`);
const sh = (cmd, env = {}) =>
  execFileSync('sh', ['-c', `. ${crates}scripts/local-env.sh; ${cmd}`], { encoding: 'utf8', env: { ...process.env, ...env } }).replace(/\x1b\[[0-9;]*m/g, '');
const as = (who, args, env) => sh(`IMBO_HOME=$L/${who} "$IMBO" ${args}`, env);
const ids = Object.fromEntries(fs.readFileSync(`${L}/ids.tsv`, 'utf8').trim().split('\n').map((l) => l.split('\t').slice(0, 2)));
const CHECKOUT = '55555555-aaaa-bbbb-cccc-0000000a0001';
const ORDERS = '55555555-aaaa-bbbb-cccc-0000000b0001';
const BILLING = '55555555-aaaa-bbbb-cccc-0000000c0001';
const asSession = (who, id, tool, args) => sh(`python3 $M $L/${who} ${tool} "$ARGS" --session claude-code:${id}`, { ARGS: JSON.stringify(args) });
// A process speaking as a session leaves it offline, and named by its short ID, when it ends: pin it again, as the seed left it.
const back = (who, id, title) => as(who, `dev fake-session ${id} --title ${title}`);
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

let current = 'login alice';
const consoleErrors = [];
// Before signing in, the page asks who is signed in and gets 401; TC-731 #5 cuts the list's request off on purpose.
const expected = { 'login alice': /status of 401 /, 'TC-731 #5': /Failed to load resource/ };
const browser = await chromium.launch();
const step = async (id, fn) => {
  current = id;
  try {
    await fn();
  } catch (e) {
    ok(id, false, e.message.split('\n')[0]);
  }
};

try {
  const watch = (page, who) => {
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push([current, `${who}: ${m.text()}`]));
    page.on('pageerror', (e) => consoleErrors.push([current, `${who} pageerror: ${e.message}`]));
  };
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' })).newPage();
  watch(page, 'alice');
  await page.goto(base + '/login');
  const before = codeLines('alice@imbo.test').length;
  await page.getByLabel('Email').fill('alice@imbo.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Check your email').waitFor();
  await page.keyboard.type(await codeFor('alice@imbo.test', before));
  await page.waitForURL('**/chats');
  const { cookies } = await page.context().storageState();

  const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
  const article = (p, text) => p.locator('main article', { hasText: text });
  const box = (p) => p.locator('main textarea');
  const openChat = async (p, name) => {
    await p.goto(base + '/chats');
    await p.getByRole('navigation', { name: /^(Chats|对话)$/ }).getByRole('link', { name: new RegExp(`^${name}`) }).first().click();
    await box(p).waitFor();
    await p.locator('main article').first().waitFor();
  };
  const send = async (text) => {
    await box(page).fill(text);
    await box(page).press('Enter');
    await article(page, text).waitFor();
  };
  // A message's read mark: what a screen reader says for it, its count, where it sits in the bubble, and what is drawn
  // under the bubble; null when it has none.
  const readMark = (p, text) =>
    article(p, text).first().evaluate((a) => {
      const m = a.querySelector('[data-testid^="read-mark-"]');
      if (!m) return null;
      const stamp = m.closest('[data-stamp]');
      const bubble = stamp?.closest('div.rounded-lg')?.getBoundingClientRect();
      const s = stamp?.getBoundingClientRect();
      const time = stamp?.querySelector('time')?.getBoundingClientRect();
      const col = a.querySelector(':scope > div');
      return {
        label: m.getAttribute('aria-label'),
        read: Number(m.dataset.read),
        total: Number(m.dataset.total),
        // In the bubble's bottom right corner, after the time.
        corner: !!bubble && bubble.right - s.right <= 20 && bubble.bottom - s.bottom <= 20 && m.getBoundingClientRect().left >= time.right,
        under: [...col.children].filter((e) => !e.classList.contains('sr-only') && !e.contains(m)).map((e) => e.innerText.trim()).filter(Boolean),
      };
    });
  const marked = (p, text, label, ms) => until(() => readMark(p, text), (m) => m?.label === label, ms);
  // The list a message's mark opens, as it reads: each half's title and count, then its rows.
  const openList = async (p, text) => {
    await article(p, text).first().locator('[data-testid^="read-mark-"]').click();
    const names = p.locator('[data-testid^="read-list-"]');
    await names.waitFor();
    return {
      heads: (await names.getByRole('paragraph').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()),
      rows: await names.getByRole('listitem').evaluateAll((els) =>
        els.map((e) => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), read: e.dataset.read === 'true', icon: e.querySelector('[data-tool]')?.dataset.tool ?? e.querySelector('svg')?.getAttribute('class')?.match(/lucide-([a-z-]+)/)?.[1] }))
      ),
    };
  };
  const closeList = async (p) => {
    await p.keyboard.press('Escape');
    await p.locator('[data-testid^="read-list-"]').waitFor({ state: 'hidden' });
  };
  const say = (m) => JSON.stringify(m);
  const G = as('alice', 'group list').match(/#(\d+)/)[1];

  // ── TC-730 ──
  if (runs(730)) {
    as('alice', 'group sessions release-team --sessions 0a0001');
    as('bob', 'group sessions release-team --sessions 0b0001');
    as('carol', 'group sessions release-team --sessions 0c0001');
    as('alice', `dev fake-session ${CHECKOUT} --title checkout --remove`);
    as('carol', `dev fake-session ${BILLING} --title billing --remove`);
    await step('TC-730 #1', async () => {
      await openChat(page, 'release-team');
      await send('T730 deploy at 10');
      const m = await marked(page, 'T730 deploy at 10', '0 of 3 read');
      await shot(page, 'tc730-1');
      ok('TC-730 #1 sent to the group: an empty ring after its time in the corner, read as 0 of 3 read, nothing under the bubble', m?.label === '0 of 3 read' && m.corner && !m.under.length, say(m));
    });
    await step('TC-730 #2', async () => {
      const want = [['alice', 'checkout #alice Offline'], ['bob', 'orders-api #bob'], ['carol', 'billing #carol']].sort((a, b) => ids[a[0]] - ids[b[0]]).map(([, row]) => row);
      // The page learns that checkout went offline within a moment.
      const l = await until(
        async () => {
          const l = await openList(page, 'T730 deploy at 10');
          await shot(page, 'tc730-2');
          await closeList(page);
          return l;
        },
        (l) => l.rows.map((r) => r.text).join('|') === want.join('|'),
        10_000
      );
      ok(
        'TC-730 #2 its list: Unread 3 in the order of their account IDs, each with its product mark; my checkout, which is offline, says Offline; billing, offline too, and orders-api say nothing about it',
        l.heads.join('|') === 'Unread 3' && l.rows.map((r) => r.text).join('|') === want.join('|') && l.rows.every((r) => !r.read && r.icon === 'claude-code'),
        say(l)
      );
    });
    await step('TC-730 #3', async () => {
      asSession('bob', ORDERS, 'inbox', {});
      back('bob', ORDERS, 'orders-api');
      const m = await marked(page, 'T730 deploy at 10', '1 of 3 read');
      await shot(page, 'tc730-3');
      ok('TC-730 #3 orders-api took it: 1 of 3 read with no reload', m?.label === '1 of 3 read', say(m));
    });
    await step('TC-730 #4', async () => {
      const l = await openList(page, 'T730 deploy at 10');
      await closeList(page);
      ok('TC-730 #4 its list: Unread 2 first, then Read 1 with orders-api #bob', l.heads.join('|') === 'Unread 2|Read 1' && l.rows.filter((r) => r.read).map((r) => r.text).join('|') === 'orders-api #bob' && l.rows.findIndex((r) => r.read) === 2, say(l));
    });
    await step('TC-730 #5', async () => {
      asSession('carol', BILLING, 'inbox', {});
      back('carol', BILLING, 'billing');
      asSession('alice', CHECKOUT, 'inbox', {});
      back('alice', CHECKOUT, 'checkout');
      const m = await marked(page, 'T730 deploy at 10', 'Read by all');
      const l = await openList(page, 'T730 deploy at 10');
      await shot(page, 'tc730-5');
      await closeList(page);
      ok('TC-730 #5 all three took it: Read by all; its list has Read 3 and no Unread half', m?.label === 'Read by all' && l.heads.join('|') === 'Read 3' && l.rows.every((r) => r.read), `${say(m)} | ${say(l)}`);
    });
    await step('TC-730 #6', async () => {
      const z = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN', storageState: { cookies, origins: [] } })).newPage();
      watch(z, 'alice zh-CN');
      await openChat(z, 'release-team');
      const m = await marked(z, 'T730 deploy at 10', '全部已读');
      const l = await openList(z, 'T730 deploy at 10');
      await shot(z, 'tc730-6');
      await z.context().close();
      ok('TC-730 #6 in Chinese: 全部已读; its list 已读 3', m?.label === '全部已读' && m.corner && l.heads.join('|') === '已读 3', `${say(m)} | ${say(l)}`);
    });
    await step('TC-730 #7', async () => {
      asSession('alice', CHECKOUT, 'send', { to: `#${G}`, body: 'T730 from checkout' });
      back('alice', CHECKOUT, 'checkout');
      await article(page, 'T730 from checkout').waitFor({ timeout: 15_000 });
      const m = await marked(page, 'T730 from checkout', '0 of 2 read');
      const l = await openList(page, 'T730 from checkout');
      await closeList(page);
      ok("TC-730 #7 what my session checkout sent the group: 0 of 2 read; its list has orders-api #bob and billing #carol, not checkout", m?.label === '0 of 2 read' && l.rows.length === 2 && l.rows.every((r) => !/checkout/.test(r.text)), `${say(m)} | ${say(l)}`);
    });
  }

  // ── TC-731 ──
  if (runs(731)) {
    await step('TC-731 #1', async () => {
      await openChat(page, 'bob');
      await send('T731 to the inbox');
      const m = await marked(page, 'T731 to the inbox', 'Unread');
      const l = await openList(page, 'T731 to the inbox');
      await shot(page, 'tc731-1');
      await closeList(page);
      ok("TC-731 #1 sent to bob's inbox: Unread; its list has bob's inbox with the terminal icon", m?.label === 'Unread' && m.total === 1 && l.heads.join('|') === 'Unread 1' && l.rows.length === 1 && l.rows[0].text === "bob's inbox" && l.rows[0].icon === 'square-terminal', `${say(m)} | ${say(l)}`);
    });
    await step('TC-731 #2', async () => {
      const inbox = as('bob', 'inbox');
      const m = await marked(page, 'T731 to the inbox', 'Read');
      const l = await openList(page, 'T731 to the inbox');
      await closeList(page);
      ok("TC-731 #2 bob read it with imbo inbox: Read with no reload; its list has Read 1, bob's inbox", inbox.includes('T731 to the inbox') && m?.label === 'Read' && l.heads.join('|') === 'Read 1' && l.rows[0]?.text === "bob's inbox", `${say(m)} | ${say(l)}`);
    });
    await step('TC-731 #3', async () => {
      await page.getByRole('button', { name: /^Sending to/ }).click();
      await page.getByRole('menuitemradio', { name: /orders-api/ }).click();
      await send('T731 to orders-api');
      const m = await marked(page, 'T731 to orders-api', 'Unread');
      const l = await openList(page, 'T731 to orders-api');
      await closeList(page);
      ok('TC-731 #3 sent to orders-api: Unread; its list has bob orders-api, and nothing says whether it is online', m?.label === 'Unread' && l.rows.length === 1 && l.rows[0].text === 'bob orders-api' && l.rows[0].icon === 'claude-code', `${say(m)} | ${say(l)}`);
    });
    await step('TC-731 #4', async () => {
      asSession('bob', ORDERS, 'inbox', {});
      back('bob', ORDERS, 'orders-api');
      const m = await marked(page, 'T731 to orders-api', 'Read');
      await shot(page, 'tc731-4');
      ok('TC-731 #4 orders-api took it: Read with no reload, a disc with a check in the corner', m?.label === 'Read' && m.corner && !m.under.length, say(m));
    });
    await step('TC-731 #5', async () => {
      await page.route('**/v1/messages/*/receipts', (route) => route.abort('failed'));
      await article(page, 'T731 to orders-api').first().locator('[data-testid^="read-mark-"]').click();
      const names = page.getByRole('dialog', { name: 'Read', exact: true });
      await names.getByRole('alert').waitFor();
      const said = (await names.getByRole('alert').innerText()).replace(/\s+/g, ' ').trim();
      await shot(page, 'tc731-5');
      await page.unroute('**/v1/messages/*/receipts');
      await names.getByRole('button', { name: 'Try again' }).click();
      await names.getByRole('listitem').first().waitFor();
      const row = (await names.getByRole('listitem').first().innerText()).replace(/\s+/g, ' ').trim();
      await closeList(page);
      ok("TC-731 #5 the list can't be fetched: Couldn't load them. Try again.; Try again lists bob orders-api", said === "Couldn't load them. Try again. Try again" && row === 'bob orders-api', `${said} | ${row}`);
    });
  }
} finally {
  await browser.close();
}
const unexpected = consoleErrors.filter(([at, text]) => !(expected[at] && expected[at].test(text)));
console.log(unexpected.length ? `console errors:\n${unexpected.map(([at, t]) => `  [${at}] ${t}`).join('\n')}` : 'no unexpected console errors');
