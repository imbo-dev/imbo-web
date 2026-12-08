// TC-675 TC-676 TC-677 TC-678 TC-679 TC-704 TC-681 (docs/TEST.md): how the web chat page draws a thread, against the local test
// server — a line above what was unread when the chat opened and the chat opening there (RULE-031), the count on
// Jump to latest (RULE-032), messages one after another from one sender and source to one place under one heading
// (RULE-030), emoji on their own drawn large (RULE-033), long text folded (RULE-034), a file's kind on its card
// (RULE-035), and a bubble as wide as its widest line (RULE-036). Setup is the TCs' 前置: `crates/scripts/local-env.sh up
// alice:bob,alice:carol`, then tests/seed.sh. The page is $IMBO_WEB, http://localhost:5190 (`npm run dev`) when that
// isn't set, and the server's IMBO_WEB_ORIGIN must be the same address. Prints PASS/FAIL per step, then any console
// errors the steps don't expect. Codes are read from $L/server.log and never printed. Optional TC numbers after the
// directory run only those (in the order above, each after the ones before it, which make its data).
// usage: [IMBO_WEB=http://localhost:5194] node web/app/tests/chat-polish.mjs <screenshot dir> [TC-… …]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const crates = new URL('../../../crates/', import.meta.url).pathname;
const base = process.env.IMBO_WEB ?? 'http://localhost:5190';
const L = '/tmp/imbo-t';
const [out, ...only] = process.argv.slice(2);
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
const BOB_ORDERS = '55555555-aaaa-bbbb-cccc-0000000b0001';
/** bob's session orders-api sends (mcp-call), then is named again: a call marks the fake session offline. */
const fromOrders = (to, body) => {
  sh(`python3 $M $L/bob send "$ARGS" --session claude-code:${BOB_ORDERS}`, { ARGS: JSON.stringify({ to, body }) });
  as('bob', 'dev', 'fake-session', BOB_ORDERS, '--title', 'orders-api');
};
const lines = (n, tag) => Array.from({ length: n }, (_, i) => `${tag} line ${i + 1} of ${n}`).join('\n');

const codeLines = (email) => fs.readFileSync(`${L}/server.log`, 'utf8').split('\n').filter((l) => l.includes('mail-log-only code=') && l.endsWith(`email=${email}`));
async function codeFor(email, after) {
  for (let i = 0; i < 50; i++) {
    const got = codeLines(email);
    if (got.length > after) return got.at(-1).match(/code=(\d+)/)[1];
    await wait(200);
  }
  throw new Error(`no code for ${email}`);
}

const TCS = ['TC-675', 'TC-676', 'TC-677', 'TC-678', 'TC-679', 'TC-704', 'TC-681'];
const runs = (tc) => !only.length || only.includes(tc);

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

// 前置 of TC-675: twelve messages from bob's terminal to alice's inbox while alice has the chat closed, three lines each.
if (runs('TC-675') || runs('TC-676')) for (let i = 1; i <= 12; i++) as('bob', 'send', 'alice', `T-U ${i}\n${lines(2, `T-U ${i}`)}`);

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
  const pane = () => page.locator('main .scroll-pane').first();
  const article = (text) => page.locator('main article', { hasText: text }).last();
  /**
   * Each message drawn, in order: its first line of text, whether it carries on a group, and whether a heading shows:
   * the group's route line (RULE-040).
   */
  const rows = () =>
    page.$$eval('main article[data-message]', (as) =>
      as.map((a) => ({
        id: Number(a.dataset.message),
        text: (a.querySelector('[data-body]')?.textContent ?? '').split('\n')[0],
        cont: a.dataset.cont === 'true',
        heading: !!a.querySelector('[data-route]'),
        picture: !!a.querySelector(':scope > img, :scope > span[aria-hidden="true"]:not(.relative)'),
      }))
    );
  const jumpButton = () => page.getByRole('button', { name: /Jump to latest/ });
  /** How far the pane is from its bottom. */
  const gap = () => pane().evaluate((p) => Math.round(p.scrollHeight - p.scrollTop - p.clientHeight));
  const openBob = async () => {
    await chat(/^bob/).click();
    await page.locator('main article').first().waitFor();
    await wait(800);
  };

  if (runs('TC-675') || runs('TC-676')) {
    let badge = 0;
    await step('TC-675 1 bob\'s chat opens on a line saying how many are new, above where they start', async () => {
      await chat(/^bob/).waitFor();
      await wait(1000);
      badge = Number((await chat(/^bob/).locator('.tabular-nums').last().textContent()).match(/\d+/)?.[0] ?? 0);
      await openBob();
      const line = page.locator('main [data-unread]');
      const said = (await line.count()) ? await line.textContent() : '';
      // The message right under the line, and the bob messages from it to the end.
      const after = await line.evaluate((el) => {
        let n = el.nextElementSibling;
        while (n && !n.matches('article')) n = n.nextElementSibling;
        return n && Number(n.dataset.message);
      });
      // Only what others sent counts: alice's own replies between them were never unread.
      // Who sent each, as a screen reader hears it: the route line's words, or a group's later message's own.
      const theirs = await page.$$eval('main article[data-message]', (as) => as.map((a) => ({ id: Number(a.dataset.message), bob: /^bob/.test(a.querySelector('.sr-only')?.textContent ?? '') })));
      const from = theirs.findIndex((r) => r.id === after);
      const bobs = theirs.slice(from).filter((r) => r.bob).length;
      const top = await line.evaluate((el) => Math.round(el.getBoundingClientRect().top - el.closest('.scroll-pane').getBoundingClientRect().top));
      await shot('TC-675', '01');
      check(
        {
          'the list said some were unread': badge > 2,
          'the line says the same number': said.trim() === `${badge} unread messages`,
          'that many from bob from it to the end': bobs === badge,
          'the pane opened on the line, near its top': top >= 0 && top < 60,
          'not at the newest': (await gap()) > 120,
        },
        `badge ${badge}; line "${said.trim()}"; ${bobs} from bob from it down; line ${top}px from the pane's top; ${await gap()}px from the bottom`
      );
    });
    await step('TC-676 1 opened on the new ones: Jump to latest counts them', async () => {
      const text = (await jumpButton().textContent()).trim();
      check({ 'the button shows the count': text === `Jump to latest${badge} new messages` }, `button "${text}"`);
    });
    await step('TC-675 2 Jump to latest: the newest shows, the line stays', async () => {
      await jumpButton().click();
      await wait(400);
      check({ 'at the bottom': (await gap()) <= 2, 'button gone': (await jumpButton().count()) === 0, 'line still there': (await page.locator('main [data-unread]').count()) === 1 }, `${await gap()}px from the bottom`);
    });
    await step('TC-675 3 opened again, nothing unread: no line, the newest shows', async () => {
      await chat(/release-team/).click();
      await page.locator('main article').first().waitFor();
      await openBob();
      await shot('TC-675', '03');
      const badgeNow = await chat(/^bob/).locator('.tabular-nums').evaluateAll((es) => es.filter((e) => /^\d+$/.test(e.textContent.trim())).length);
      check({ 'no line': (await page.locator('main [data-unread]').count()) === 0, 'at the bottom': (await gap()) <= 2, 'no count in the list': badgeNow === 0 }, `${await gap()}px from the bottom; count elements in bob's row ${badgeNow}`);
    });
    await step('TC-676 2 scrolled up, two arrive from bob: the button counts 2, and no line is drawn above them', async () => {
      await pane().hover();
      await page.mouse.wheel(0, -800);
      await wait(500);
      as('bob', 'send', 'alice', 'T-J one');
      as('bob', 'send', 'alice', 'T-J two');
      await page.locator('main article', { hasText: 'T-J two' }).waitFor();
      await wait(500);
      const text = (await jumpButton().textContent()).trim();
      await shot('TC-676', '02');
      const lines = await page.locator('main [data-unread]').count();
      check({ 'counts 2': text === 'Jump to latest2 new messages', 'no new-messages line: they came with the chat open': lines === 0 }, `button "${text}"; ${lines} lines`);
    });
    await step('TC-676 3 Jump to latest: at the newest, the button and its count go', async () => {
      await jumpButton().click();
      await wait(400);
      check({ 'at the bottom': (await gap()) <= 2, 'button gone': (await jumpButton().count()) === 0 }, `${await gap()}px from the bottom`);
    });
  }

  if (runs('TC-677')) {
    if (!runs('TC-675') && !runs('TC-676')) await openBob();
    await step('TC-677 1 two from bob\'s terminal to alice\'s inbox: one heading and picture, the second closes up under the first', async () => {
      // One to alice's session first, so the two to her inbox start a group of their own.
      as('bob', 'send', 'alice/checkout', 'T-G before');
      as('bob', 'send', 'alice', 'T-G first');
      // Two lines, the last the widest: the time still goes on it (RULE-036).
      as('bob', 'send', 'alice', 'T-G second\nT-G second, last line the widest');
      await article('T-G second').waitFor();
      await wait(500);
      const all = await rows();
      const a = all.find((r) => r.text === 'T-G first');
      const b = all.find((r) => r.text.startsWith('T-G second'));
      const space = await page.evaluate(() => {
        const [x, y] = [...document.querySelectorAll('main article')].filter((e) => /T-G (first|second)/.test(e.textContent)).map((e) => e.querySelector('[data-body]').parentElement.getBoundingClientRect());
        return Math.round(y.top - x.bottom);
      });
      await shot('TC-677', '01');
      check({ 'first has heading and picture': a.heading && a.picture && !a.cont, 'second has neither': b.cont && !b.heading && !b.picture, 'bubbles 8px apart': space === 8 }, `${JSON.stringify([a, b])}; ${space}px between the bubbles`);
    });
    await step('TC-677 2 the second: its time in its bubble\'s bottom right corner, nothing where the picture would be; hovering shows Reply beside it, along its foot', async () => {
      const row = article('T-G second');
      await page.mouse.move(0, 0);
      await wait(300);
      // The bubble, its time, and the space where a picture would be (the row's first child, before the column).
      const look = () =>
        row.evaluate((a) => {
          const bubble = a.querySelector('[data-body]').parentElement;
          // The time is drawn from its data-clock attribute, after the last word.
          const time = bubble.querySelector('[data-stamp] time');
          const [b, t] = [bubble.getBoundingClientRect(), time?.getBoundingClientRect()];
          // The text's last line: the time sits on it, at the bubble's right end, or under it when that line is full.
          const walk = document.createTreeWalker(bubble.querySelector('[data-body]'), NodeFilter.SHOW_TEXT);
          let node;
          for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim()) node = n;
          const range = document.createRange();
          if (node) range.selectNodeContents(node);
          const last = node && [...range.getClientRects()].at(-1);
          return {
            clock: time?.dataset.clock ?? '',
            opacity: time ? getComputedStyle(time.parentElement).opacity : '',
            corner: !!t && !!last && b.right - t.right <= 16 && t.top >= last.top && t.bottom <= b.bottom,
            slot: a.firstElementChild.textContent.trim(),
            bubble: { r: Math.round(b.right), b: Math.round(b.bottom) },
          };
        });
      const before = await look();
      await row.locator('[data-body]').hover();
      await wait(300);
      // The bar Reply sits in, past the bubble's far side, its middle 8 px over the bubble's foot.
      const reply = await row.getByRole('button', { name: 'Reply' }).evaluate((b) => {
        const bar = b.parentElement.getBoundingClientRect();
        return { opacity: getComputedStyle(b.parentElement).opacity, l: Math.round(bar.left), m: Math.round((bar.top + bar.bottom) / 2) };
      });
      const said = await row.locator('p.sr-only').textContent();
      // Each bubble's lines of text, and whether its time shares the last of them with nothing drawn under it.
      const lines = (text) =>
        article(text).evaluate((a) => {
          const body = a.querySelector('[data-body]');
          const bubble = body.parentElement;
          const range = document.createRange();
          const rects = [];
          const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
          for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim()) (range.selectNodeContents(n), rects.push(...[...range.getClientRects()].filter((r) => r.width > 0)));
          const last = rects.at(-1);
          const t = bubble.querySelector('[data-stamp]').getBoundingClientRect();
          const b = bubble.getBoundingClientRect();
          // No line under the last one: what is left below it is less than half a line.
          const under = b.bottom - parseFloat(getComputedStyle(bubble).paddingBottom) - last.bottom;
          return { lines: new Set(rects.map((r) => Math.round(r.top))).size, sameLine: t.top < last.bottom && t.bottom > last.top, under: Math.round(under), half: Math.round(last.height / 2) };
        });
      const [one, two] = [await lines('T-G first'), await lines('T-G second')];
      await shot('TC-677', '02');
      check(
        {
          'time in the bubble\'s bottom right corner, shown without hovering': /^\d\d:\d\d$/.test(before.clock) && before.opacity !== '0' && before.corner,
          'nothing where the picture would be': before.slot === '',
          'Reply shows, beside the bubble along its foot': reply.opacity === '1' && reply.l >= before.bubble.r && Math.abs(before.bubble.b - 8 - reply.m) <= 1,
          'who sent it is still read out': /bob/.test(said) && /your inbox/.test(said),
          'a one-line message: one line high, its time on that line': one.lines === 1 && one.sameLine && one.under < one.half,
          'last line the widest: the time on it, no line of its own': two.lines === 2 && two.sameLine && two.under < two.half,
        },
        `${JSON.stringify(before)}; Reply's bar opacity ${reply.opacity}, left ${reply.l} middle ${reply.m}; read out "${said}"; T-G first ${JSON.stringify(one)}, T-G second ${JSON.stringify(two)}`
      );
    });
    await step('TC-677 3 to alice\'s session checkout instead: a heading again', async () => {
      as('bob', 'send', 'alice/checkout', 'T-G to checkout');
      await article('T-G to checkout').waitFor();
      await wait(300);
      const r = (await rows()).find((x) => x.text === 'T-G to checkout');
      const head = await article('T-G to checkout').locator('[data-route]').first().textContent();
      check({ 'new heading': !r.cont && r.heading && /to alice checkout/.test(head) }, `${JSON.stringify(r)}; "${head}"`);
    });
    await step('TC-677 4 from bob\'s session orders-api: a heading again; its next one closes up', async () => {
      fromOrders('alice', 'T-G from orders-api');
      fromOrders('alice', 'T-G orders-api again');
      await article('T-G orders-api again').waitFor();
      await wait(300);
      const all = await rows();
      const a = all.find((x) => x.text === 'T-G from orders-api');
      const b = all.find((x) => x.text === 'T-G orders-api again');
      check({ 'source changed: heading': !a.cont && a.heading, 'same source again: closes up': b.cont && !b.heading }, JSON.stringify([a, b]));
    });
    await step('TC-677 5 two sent from this page: the second closes up on the right, on its way and once sent', async () => {
      const box = page.locator('textarea.composer');
      let held = [];
      await page.route('**/v1/messages', async (r) => {
        if (r.request().method() !== 'POST') return r.continue();
        await wait(1500);
        return r.continue();
      });
      await box.fill('T-G mine one');
      await box.press('Enter');
      await box.fill('T-G mine two');
      await box.press('Enter');
      await wait(400);
      held = await page.$$eval('main article:not([data-message])', (as) => as.map((a) => ({ cont: a.dataset.cont === 'true', text: a.querySelector('[data-body]')?.textContent })));
      await article('T-G mine two').locator('xpath=self::*[@data-message]').waitFor();
      await page.unroute('**/v1/messages');
      await wait(800);
      const all = await rows();
      const a = all.find((x) => x.text === 'T-G mine one');
      const b = all.find((x) => x.text === 'T-G mine two');
      const side = await article('T-G mine two').evaluate((e) => getComputedStyle(e.querySelector('[data-body]').closest('.flex-col')).alignItems);
      await shot('TC-677', '05');
      check(
        { 'on its way: the second closes up': held.length === 2 && !held[0].cont && held[1].cont, 'sent: first has heading, second closes up': a && b && !a.cont && a.heading && b.cont && !b.heading, 'on the right': side === 'flex-end' },
        `on the way ${JSON.stringify(held)}; sent ${JSON.stringify([a, b])}; ${side}`
      );
    });
    await step('TC-677 6 the same two 6 minutes apart: the second has its own heading', async () => {
      as('bob', 'send', 'alice', 'T-G gap a');
      as('bob', 'send', 'alice', 'T-G gap b');
      await article('T-G gap b').waitFor();
      // The server's copy of the first, 6 minutes earlier than the second: everything else as sent.
      await page.route(/\/v1\/conversations\/\d+\/messages/, async (r) => {
        const res = await r.fetch();
        const body = await res.json();
        const a = body.messages.find((m) => m.body === 'T-G gap a');
        const b = body.messages.find((m) => m.body === 'T-G gap b');
        if (a && b) a.created_at = new Date(Date.parse(b.created_at) - 6 * 60_000).toISOString();
        return r.fulfill({ response: res, json: body });
      });
      await page.reload();
      await article('T-G gap b').waitFor();
      await wait(800);
      await page.unroute(/\/v1\/conversations\/\d+\/messages/);
      const b = (await rows()).find((x) => x.text === 'T-G gap b');
      check({ 'own heading': !b.cont && b.heading }, JSON.stringify(b));
    });
    await step('TC-677 7 in release-team, two from bob\'s terminal: the second closes up; carol\'s between starts another', async () => {
      const G = sh('IMBO_HOME=$L/alice "$IMBO" group list').match(/#(\d+)/)[1];
      as('bob', 'send', `#${G}`, 'T-G group one');
      as('bob', 'send', `#${G}`, 'T-G group two');
      as('carol', 'send', `#${G}`, 'T-G group carol');
      as('bob', 'send', `#${G}`, 'T-G group three');
      await chat(/release-team/).click();
      await article('T-G group three').waitFor();
      await wait(600);
      const all = await rows();
      const [one, two, carol, three] = ['one', 'two', 'carol', 'three'].map((w) => all.find((x) => x.text === `T-G group ${w}`));
      await shot('TC-677', '07');
      check({ 'two closes up': two.cont && !two.heading, 'carol and the next bob start groups': !carol.cont && carol.heading && !three.cont && three.heading, 'one starts': !one.cont }, JSON.stringify([one, two, carol, three]));
    });
  }

  // Carol's chat for the rest, so bob's stays under the 30 a minute a chat may take.
  const openCarol = async () => {
    await chat(/^carol/).click();
    await page.locator('main article').first().waitFor();
    await wait(600);
  };
  const carolSays = async (text, ...files) => {
    as('carol', 'send', 'alice', text, ...files.flatMap((f) => ['--file', f]));
    await page.locator('main [data-body]', { hasText: text.split('\n')[0] }).first().waitFor();
    await wait(500);
  };
  let carolOpen = false;
  const carolReady = async () => {
    if (carolOpen) return;
    // A chat with carol only exists once one of them writes.
    as('carol', 'send', 'alice', 'T-E hello');
    await chat(/^carol/).waitFor({ timeout: 15_000 });
    await openCarol();
    carolOpen = true;
  };

  if (runs('TC-678')) {
    await step('TC-678 1 two emoji alone: large, with no bubble; with a word or a digit, a bubble as usual', async () => {
      await carolReady();
      await carolSays('🎉🚀');
      await carolSays('1🎉');
      await carolSays('ok 🎉');
      const look = (text) =>
        page.locator('main [data-body]', { hasText: text }).last().evaluate((e) => ({
          emoji: e.hasAttribute('data-emoji'),
          size: getComputedStyle(e).fontSize,
          bubble: getComputedStyle(e.parentElement).backgroundColor !== 'rgba(0, 0, 0, 0)' && e.parentElement.tagName === 'DIV' && !e.parentElement.matches('.flex-col'),
        }));
      const [big, digit, word] = [await look('🎉🚀'), await look('1🎉'), await look('ok 🎉')];
      await shot('TC-678', '01');
      check({ 'emoji alone: large, no bubble': big.emoji && big.size === '28px' && !big.bubble, 'with a digit: bubble': !digit.emoji && digit.bubble, 'with a word: bubble': !word.emoji && word.bubble }, JSON.stringify({ big, digit, word }));
    });
  }

  if (runs('TC-679')) {
    const LONG = lines(30, 'T-F');
    const tall = () => page.locator('main [data-body]', { hasText: 'T-F line 1 of 30' }).last();
    const toggle = () => article('T-F line 1 of 30').getByRole('button', { name: /Show (more|less)/ });
    const measure = () => tall().evaluate((e) => ({ h: e.clientHeight, line: parseFloat(getComputedStyle(e).lineHeight), folded: e.hasAttribute('data-folded') }));
    await step('TC-679 1 30 lines: 10 show, then Show more', async () => {
      await carolReady();
      await carolSays(LONG);
      const m = await measure();
      const expanded = await toggle().getAttribute('aria-expanded');
      await shot('TC-679', '01');
      check({ 'folded to 10 lines': m.folded && Math.abs(m.h - 10 * m.line) <= 1, 'Show more, not expanded': (await toggle().textContent()) === 'Show more' && expanded === 'false' }, `${m.h}px at ${m.line}px a line; aria-expanded ${expanded}`);
    });
    await step('TC-679 2 Show more: all 30 lines, then Show less folds it again', async () => {
      await toggle().click();
      await wait(200);
      const open = await measure();
      const said = await toggle().textContent();
      await shot('TC-679', '02');
      await toggle().click();
      await wait(200);
      const again = await measure();
      check({ 'all of it': !open.folded && Math.abs(open.h - 30 * open.line) <= 2 && said === 'Show less', 'folded again': again.folded && Math.abs(again.h - 10 * again.line) <= 1 }, `${open.h}px open, "${said}"; ${again.h}px after Show less`);
    });
    await step('TC-679 3 found by Search in this chat on line 28: the message opens whole', async () => {
      await page.getByRole('button', { name: 'Search in this chat' }).click();
      await page.getByRole('searchbox', { name: 'Search in this chat' }).fill('T-F line 28');
      const hit = page.getByRole('list', { name: 'Messages found' }).getByRole('listitem').first();
      await hit.waitFor();
      await hit.click();
      await wait(1200);
      const m = await measure();
      await shot('TC-679', '03');
      check({ 'opened whole': !m.folded && Math.abs(m.h - 30 * m.line) <= 2 }, `${m.h}px`);
    });
    await step('TC-679 4 14 lines: not folded', async () => {
      await carolSays(lines(14, 'T-F short'));
      const m = await page.locator('main [data-body]', { hasText: 'T-F short line 1 of 14' }).last().evaluate((e) => ({ folded: e.hasAttribute('data-folded'), buttons: [...e.parentElement.querySelectorAll('button')].filter((b) => /^Show (more|less)$/.test(b.textContent.trim())).length }));
      check({ 'whole, no Show more': !m.folded && m.buttons === 0 }, JSON.stringify(m));
    });
  }

  if (runs('TC-704')) {
    // The kinds of RULE-035: the art drawn on the card, its hue, and the page colour the hue sets (one per mode).
    const KINDS = [
      ['t-k.pdf', 'PDF', 'file-pdf', 'red', '#FF8A84'],
      ['t-k.xlsx', 'Spreadsheet', 'file-sheet', 'green', '#60E385'],
      ['t-k.pptx', 'Presentation', 'file-slides', 'orange', '#FFAB6D'],
      ['t-k.docx', 'Document', 'file-text', 'blue', '#6EB0FF'],
      ['t-k.zip', 'Archive', 'file-archive', 'yellow', '#FFD335'],
      ['t-k.png', 'Image', 'file-image', 'cyan', '#3ADFD7'],
      ['t-k.mp3', 'Audio', 'file-audio', 'pink', '#FA8AC2'],
      ['t-k.ts', 'Source code', 'file-code', 'cyan', '#3ADFD7'],
      ['t-k.txt', 'Text', 'file-text', 'blue', '#6EB0FF'],
      ['t-k.bin', null, 'file', undefined, '#C1BDB4'],
    ];
    const readCards = () =>
      article('T-K kinds').locator('li').evaluateAll((lis) =>
        lis.map((li) => {
          const svg = li.querySelector('svg.file-icon');
          const css = svg && getComputedStyle(svg);
          return {
            name: li.querySelector('.text-body')?.textContent,
            meta: li.querySelector('.text-caption')?.textContent,
            art: svg?.dataset.art,
            hue: svg?.dataset.hue,
            page: css?.getPropertyValue('--file-icon-page').trim().toUpperCase(),
            size: svg && `${svg.getBoundingClientRect().width}x${svg.getBoundingClientRect().height}`,
            play: !!li.querySelector('[data-testid^="file-video-"]'),
          };
        })
      );
    const kindsMet = (cards) =>
      Object.fromEntries(
        KINDS.map(([n, word, art, hue, page]) => {
          const c = cards.find((x) => x.name === n) ?? {};
          const meta = word ? c.meta?.endsWith(word) : /^\d+(\.\d)? (B|KB)$/.test(c.meta ?? '');
          return [`${n}: ${word ?? 'size only'}, ${art} ${hue ?? 'neutral'} ${page}, 32x32`, meta && c.art === art && c.hue === hue && c.page === page && c.size === '32x32'];
        })
      );
    /** The whole message on one screen: a taller window for the shot, then the one the steps run in. */
    const shotKinds = async (name) => {
      await page.setViewportSize({ width: 1280, height: 1100 });
      await article('T-K kinds').evaluate((e) => e.scrollIntoView({ block: 'end' }));
      await page.screenshot({ path: `${out}/tc-704-${name}.png` });
      await page.setViewportSize({ width: 1280, height: 800 });
    };
    await step('TC-704 1 a file of each kind: each card names its kind after the size, with the art of its kind in its hue at 32 px; the bin a neutral page and only its size; the mp4 keeps its play button', async () => {
      await carolReady();
      const files = [...KINDS.map(([n]) => n), 't-k.mp4'].map((n) => {
        fs.writeFileSync(`${L}/${n}`, `T-K ${n}\n`);
        return `${L}/${n}`;
      });
      await carolSays('T-K kinds', ...files);
      await article('T-K kinds').locator('li svg.file-icon[data-art="file-image"]').waitFor();
      const cards = await readCards();
      await shotKinds('01-dark');
      const mp4 = cards.find((c) => c.name === 't-k.mp4') ?? {};
      check({ ...kindsMet(cards), 'mp4: play button, no file icon, Video': mp4.play && !mp4.art && mp4.meta?.endsWith('Video') }, JSON.stringify(cards));
    });
    await step('TC-704 2 the same cards on the light theme (data-theme="light"): same art, hues and pages', async () => {
      await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
      try {
        const cards = await readCards();
        await shotKinds('02-light');
        check(kindsMet(cards), JSON.stringify(cards));
      } finally {
        await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      }
    });
  }

  if (runs('TC-681')) {
    const WRAPS = 'T-W The deploy to production starts after lunch, once the staging smoke tests pass and the release notes are approved by the team.';
    await step('TC-681 1 text that wraps: the bubble ends at its widest line, the lines as before', async () => {
      await carolReady();
      await carolSays(WRAPS);
      const m = await page.locator('main [data-body]', { hasText: 'T-W The deploy' }).last().evaluate((e) => {
        const b = e.parentElement;
        const snug = { w: b.offsetWidth, h: e.offsetHeight };
        const was = b.style.width;
        b.style.width = '';
        const css = { w: b.offsetWidth, h: e.offsetHeight };
        b.style.width = was;
        return { snug, css };
      });
      await shot('TC-681', '01');
      check({ 'narrower than CSS would make it': m.snug.w < m.css.w - 8, 'as many lines': m.snug.h === m.css.h && m.css.h > 30 }, JSON.stringify(m));
    });
    await step('TC-681 2 with a code block: as wide as CSS makes it', async () => {
      await carolSays('T-W code below, which wraps before the block because this line is long enough to wrap\n```\nshort\n```');
      const w = await page.locator('main [data-body]', { hasText: 'T-W code below' }).last().evaluate((e) => e.parentElement.style.width);
      check({ 'no width set': w === '' }, `style width "${w}"`);
    });
    await step('TC-681 3 390 px wide: still ends at its widest line, nothing wider than the page', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await wait(600);
      const m = await page.locator('main [data-body]', { hasText: 'T-W The deploy' }).last().evaluate((e) => {
        const b = e.parentElement;
        const snug = { w: b.offsetWidth, h: e.offsetHeight };
        b.style.width = '';
        const css = { w: b.offsetWidth, h: e.offsetHeight };
        return { snug, css, page: [document.scrollingElement.scrollWidth, document.scrollingElement.clientWidth] };
      });
      await shot('TC-681', '03');
      check({ 'snug and same lines': m.snug.w <= m.css.w && m.snug.h === m.css.h, 'fits the page': m.page[0] <= m.page[1] }, JSON.stringify(m));
    });
  }
} finally {
  await browser.close();
}
// Signing in asks for the account before there is one: 401 (as in markdown.mjs).
const unexpected = consoleErrors.filter(([at, text]) => !(at === 'login' && /status of 401 /.test(text)));
console.log(unexpected.length ? '' : '\nno console errors');
for (const [at, text] of unexpected) console.log(`console error during ${at}: ${text}`);
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`${failed} failed, ${unexpected.length} unexpected console errors`);
process.exit(failed || unexpected.length ? 1 : 0);
