// TC-776 TC-777 (docs/TEST.md): where the web draws the line above what was unread when a chat or a session pane opened,
// and the count on it (RULE-031) — in a pane this page has shown before, when messages leave one right after another as
// the chat opens, and when the chat list's answers come late — against the local test server. Setup is the TCs' 前置:
// `crates/scripts/local-env.sh up alice:bob,alice:carol`, then tests/seed.sh. The page is $IMBO_WEB,
// http://localhost:5190 (`npm run dev`) when that isn't set, and the server's IMBO_WEB_ORIGIN must be the same address.
// bob's messages go through the API with his computer's token, so eleven leave within 0.2 s; the server takes 30 a
// minute in one chat, the seed's included, so the steps wait for room. Prints PASS/FAIL per step, then any console errors the steps
// don't expect. Codes are read from $L/server.log and never printed. Optional TC numbers after the directory run only
// those. IMBO_TEST_HOME and IMBO_TEST_PORT name another environment, as for crates/scripts/local-env.sh.
// usage: [IMBO_WEB=http://localhost:5194] node web/app/tests/unread.mjs <screenshot dir> [TC-… …]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const crates = new URL('../../../crates/', import.meta.url).pathname;
const base = process.env.IMBO_WEB ?? 'http://localhost:5190';
const L = process.env.IMBO_TEST_HOME ?? '/tmp/imbo-t';
const API = `http://127.0.0.1:${process.env.IMBO_TEST_PORT ?? 18080}`;
const [out, ...only] = process.argv.slice(2);
const runs = (tc) => !only.length || only.includes(tc);
fs.mkdirSync(out, { recursive: true });
const checks = [];
const ok = (name, cond, detail = '') => {
  const line = `${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/[\n\t]+/g, ' ')}` : ''}`;
  checks.push(line);
  console.log(line);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, env = {}) => execFileSync('sh', ['-c', `. ${crates}scripts/local-env.sh; ${cmd}`], { encoding: 'utf8', env: { ...process.env, ...env } });
const as = (who, ...args) => execFileSync('sh', ['-c', `. ${crates}scripts/local-env.sh; IMBO_HOME=$L/${who} "$IMBO" "$@"`, 'sh', ...args], { encoding: 'utf8' });
const ids = Object.fromEntries(fs.readFileSync(`${L}/ids.tsv`, 'utf8').trim().split('\n').map((l) => l.split('\t').slice(0, 2)));
const CHECKOUT = '55555555-aaaa-bbbb-cccc-0000000a0001';
/** alice's session checkout writes to her (mcp-call), then is named again: a call marks the fake session offline. */
const fromCheckout = (body) => {
  sh(`python3 $M $L/alice send "$ARGS" --session claude-code:${CHECKOUT}`, { ARGS: JSON.stringify({ to: ids.alice, body }) });
  as('alice', 'dev', 'fake-session', CHECKOUT, '--title', 'checkout');
};

const bob = { authorization: `Bearer ${fs.readFileSync(`${L}/bob/credentials`, 'utf8').match(/^token = "(.*)"/m)[1]}`, 'content-type': 'application/json' };
const asBob = async (path) => (await fetch(API + path, { headers: bob })).json();
// When the chat's newest messages were written: the seed's and an earlier run's count against the server's limit too.
const withAlice = (await asBob('/v1/conversations')).conversations.find((c) => String(c.peer?.id) === ids.alice);
const sent = withAlice ? (await asBob(`/v1/conversations/${withAlice.id}/messages?limit=100`)).messages.map((m) => Date.parse(m.created_at)) : [];
/** bob's terminal writes to alice's inbox. */
async function say(body) {
  const r = await fetch(`${API}/v1/messages`, { method: 'POST', headers: bob, body: JSON.stringify({ to: 'alice', body, client_msg_id: crypto.randomUUID() }) });
  if (r.status !== 201) throw new Error(`bob's message: ${r.status} ${await r.text()}`);
  sent.push(Date.now());
}
/** Waits until bob may send `n` more: the server takes 30 messages a minute in one chat. */
async function room(n) {
  while (sent.filter((at) => Date.now() - at < 62_000).length + n > 30) await wait(1000);
}

const codeLines = (email) => fs.readFileSync(`${L}/server.log`, 'utf8').split('\n').filter((l) => l.includes('mail-log-only code=') && l.endsWith(`email=${email}`));
async function codeFor(email, after) {
  for (let i = 0; i < 50; i++) {
    const got = codeLines(email);
    if (got.length > after) return got.at(-1).match(/code=(\d+)/)[1];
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
/** The step passes when every condition holds; the ones that don't are named before the readings. */
const check = (conds, detail) => {
  const unmet = Object.entries(conds).filter(([, met]) => !met).map(([name]) => name);
  ok(current, !unmet.length, `${unmet.length ? `not met: ${unmet.join('; ')}. ` : ''}${detail}`);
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

  const shot = (tc, n) => page.screenshot({ path: `${out}/${tc.toLowerCase()}-${n}.png` });
  const chat = (name) => page.getByRole('navigation', { name: 'Chats' }).getByRole('link', { name }).first();
  const session = (name) => page.getByRole('navigation', { name: 'Sessions' }).getByRole('link', { name }).first();
  /** The count on a row of a list, said to a screen reader as `sr`: 0 when the row has none. */
  const count = (row, sr) => row.locator('.sr-only', { hasText: sr }).evaluateAll((es) => (es.length ? Number(es[0].parentElement.firstChild.textContent) : 0));
  const dot = () => count(chat(/^bob/), /^\s*unread$/);
  /** The unread line: what it says and the first line of the message right under it. */
  const line = () =>
    page.evaluate(() => {
      const el = document.querySelector('main [data-unread]');
      if (!el) return null;
      let n = el.nextElementSibling;
      while (n && !n.matches('article')) n = n.nextElementSibling;
      return { says: el.textContent.trim(), above: (n?.querySelector('[data-body]')?.textContent ?? '').split('\n')[0] };
    });
  const drawn = (l) => (l ? `"${l.says}" above "${l.above}"` : 'no line');
  const is = (l, n, first) => l?.says === `${n} unread messages` && l.above === first;
  const shows = (text) => page.locator('main article', { hasText: text }).first().waitFor();
  /** The page loaded again on the chat list: it has shown no chat yet. */
  const reload = async () => {
    await page.goto(base + '/chats');
    await chat(/^bob/).waitFor();
    await wait(1500);
  };
  /** Another chat in the pane; what bob's pane showed stays loaded. */
  const away = async () => {
    await chat(/release-team/).click();
    await shows('Deploy window starts');
    await wait(500);
  };
  const openBob = async () => {
    await chat(/^bob/).click();
    await page.locator('main article').first().waitFor();
  };
  const until = async (fn, good, ms = 10_000) => {
    const end = Date.now() + ms;
    let v;
    do {
      v = await fn();
      if (good(v)) return v;
      await wait(200);
    } while (Date.now() < end);
    return v;
  };
  /** The chat list's answers come `ms` late, as on a slow connection. */
  const LIST = /\/v1\/conversations$/;
  const slowList = (ms) => page.route(LIST, async (route) => (await wait(ms), route.continue().catch(() => {})));

  // 前置: alice has read bob's chat on this page, and another chat is in the pane.
  await openBob();
  await wait(1500);
  await away();

  if (runs('TC-776')) {
    /** bob sends three with the chat closed, the list counts them, and the chat opens. */
    const three = async (tag) => {
      await room(3);
      for (let i = 1; i <= 3; i++) await say(`${tag} ${i}`);
      const counted = await until(dot, (n) => n === 3);
      await openBob();
      await shows(`${tag} 3`);
      await wait(1500);
      return { counted, l: await line(), left: await until(dot, (n) => n === 0, 5_000) };
    };
    await step('TC-776 1 a chat shown before, opened again with three new: the line is above the first of them', async () => {
      const { counted, l, left } = await three('T776 a');
      await shot('TC-776', '01');
      check({ 'the list counted 3': counted === 3, 'the line says 3, above the first new one': is(l, 3, 'T776 a 1'), 'the red dot goes': left === 0 }, `list ${counted}; ${drawn(l)}; list after ${left}`);
    });
    await step('TC-776 2 again, after an opening that drew a line: a line above the first of the next three', async () => {
      await away();
      const { counted, l, left } = await three('T776 b');
      await shot('TC-776', '02');
      check({ 'the list counted 3': counted === 3, 'the line says 3, above the first new one': is(l, 3, 'T776 b 1'), 'the red dot goes': left === 0 }, `list ${counted}; ${drawn(l)}; list after ${left}`);
    });
    await step('TC-776 3 a session pane shown before, opened again with two new replies: the line is above the first', async () => {
      await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: /Sessions/ }).click();
      await session(/checkout/).click();
      await page.locator('main article').first().waitFor();
      await wait(1500);
      await session(/docs-site/).click();
      await page.locator('textarea.composer').waitFor();
      await wait(500);
      fromCheckout('T776 s 1');
      fromCheckout('T776 s 2');
      const row = session(/checkout|0a0001/);
      const counted = await until(() => count(row, /^\s*new repl(y|ies)$/), (n) => n === 2, 15_000);
      await row.click();
      await shows('T776 s 2');
      await wait(1500);
      const l = await line();
      await shot('TC-776', '03');
      check({ 'the list counted 2': counted === 2, 'the line says 2, above the first new reply': is(l, 2, 'T776 s 1') }, `list ${counted}; ${drawn(l)}`);
      await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: /Chats/ }).click();
      await away();
    });
  }

  if (runs('TC-777')) {
    /** bob sends eleven one right after another; bob's row is clicked 0.4 s after the first has left. */
    const burst = async (tag) => {
      await room(11);
      let first, refused;
      const t0 = Date.now();
      const all = (async () => {
        for (let i = 1; i <= 11; i++) {
          await say(`${tag} ${i}`);
          first ??= Date.now();
        }
        return Date.now() - t0;
      })().catch((e) => void (refused = e));
      while (!first && !refused) await wait(5);
      await wait(380 - (Date.now() - first));
      const said = await dot();
      await wait(400 - (Date.now() - first));
      const at = Date.now() - first;
      await chat(/^bob/).click();
      const took = await all;
      if (refused) throw refused;
      await shows(`${tag} 11`);
      await wait(3000);
      return { l: await line(), said, timing: `11 sent in ${took} ms, clicked ${at} ms after the first with the list at ${said}` };
    };
    await step('TC-777 1 eleven in a row, the chat opened for the first time 0.4 s after the first: 11, above the first', async () => {
      await reload();
      const { l, said, timing } = await burst('T777 a');
      await shot('TC-777', '01');
      check({ 'the list had not counted all eleven': said < 11, 'the line says 11, above the first': is(l, 11, 'T777 a 1') }, `${timing}; ${drawn(l)}`);
    });
    await step('TC-777 2 eleven in a row, the chat opened again 0.4 s after the first: 11, above the first', async () => {
      await away();
      const { l, said, timing } = await burst('T777 b');
      await shot('TC-777', '02');
      check({ 'the list had not counted all eleven': said < 11, 'the line says 11, above the first': is(l, 11, 'T777 b 1') }, `${timing}; ${drawn(l)}`);
    });
    await step("TC-777 3 the list's answers 2 s late, three new, the chat opened 0.4 s after: 3, above the first, and no red dot left", async () => {
      await reload();
      await room(3);
      await slowList(2000);
      for (let i = 1; i <= 3; i++) await say(`T777 c ${i}`);
      await wait(400);
      const said = await dot();
      await chat(/^bob/).click();
      await shows('T777 c 3');
      await wait(1000);
      const l = await line();
      await shot('TC-777', '03');
      await wait(5000);
      const left = await dot();
      await page.unroute(LIST);
      check({ 'the list had not counted them': said === 0, 'the line says 3, above the first': is(l, 3, 'T777 c 1'), 'no red dot 5 s on': left === 0 }, `list at the click ${said}; ${drawn(l)}; list after ${left}`);
    });
    await step("TC-777 4 the page loads on the chat with two unread, the list's answers 2 s late: 2, above the first, and no red dot left", async () => {
      const url = page.url();
      await away();
      await room(2);
      for (let i = 1; i <= 2; i++) await say(`T777 d ${i}`);
      const counted = await until(dot, (n) => n === 2);
      await slowList(2000);
      await page.goto(url);
      await shows('T777 d 2');
      await wait(4000);
      const l = await line();
      await shot('TC-777', '04');
      const left = await until(dot, (n) => n === 0, 5_000);
      await page.unroute(LIST);
      check({ 'the list counted 2': counted === 2, 'the line says 2, above the first': is(l, 2, 'T777 d 1'), 'no red dot left': left === 0 }, `list ${counted}; ${drawn(l)}; list after ${left}`);
    });
    await step('TC-777 5 nothing unread, one arrives 1.5 s after the chat opened: no line', async () => {
      await reload();
      await room(1);
      await openBob();
      await wait(1500);
      // A server not reset since the last run still shows that run's.
      const late = page.locator('main article', { hasText: 'T777 e' });
      const had = await late.count();
      await say('T777 e');
      const has = await until(() => late.count(), (n) => n > had);
      await wait(3000);
      const l = await line();
      await shot('TC-777', '05');
      check({ 'the message came': has === had + 1, 'no line': l === null, 'no red dot': (await dot()) === 0 }, `${drawn(l)}; list ${await dot()}`);
    });
    await step("TC-777 6 the list's answers 5 s late, one read with the chat open, one more while another chat is open: 1, above the second", async () => {
      await room(2);
      await slowList(5000);
      await say('T777 f 1');
      await shows('T777 f 1');
      await wait(1000);
      await chat(/release-team/).click();
      await shows('Deploy window starts');
      await say('T777 f 2');
      await wait(300);
      await chat(/^bob/).click();
      await shows('T777 f 2');
      await wait(1500);
      const l = await line();
      await shot('TC-777', '06');
      await page.unroute(LIST);
      check({ 'the line says 1, above the second': l?.says === '1 unread message' && l.above === 'T777 f 2' }, drawn(l));
    });
  }
} finally {
  await browser.close();
}
// Signing in asks for the account before there is one: 401 (as in chat-polish.mjs).
const unexpected = consoleErrors.filter(([at, text]) => !(at === 'login' && /status of 401 /.test(text)));
console.log(unexpected.length ? '' : '\nno console errors');
for (const [at, text] of unexpected) console.log(`console error during ${at}: ${text}`);
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`${failed} failed, ${unexpected.length} unexpected console errors`);
// A TC number this script doesn't know runs nothing: that is not a pass.
process.exit(failed || unexpected.length || !checks.length ? 1 : 0);
