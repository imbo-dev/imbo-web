// TC-668 (docs/TEST.md): a message's text drawn as Markdown on the web (RULE-026), against the local test server. Setup
// is the TC's 前置: `crates/scripts/local-env.sh up alice:bob,alice:carol`, then tests/seed.sh. The page is $IMBO_WEB,
// http://localhost:5190 (`npm run dev`) when that isn't set, and the server's IMBO_WEB_ORIGIN must be the same address.
// Requests to imbo.dev get a stub reply here and any other address off this computer is refused, so nothing leaves the
// machine. Prints PASS/FAIL per step, then any console errors the steps don't expect. Codes are read from
// $L/server.log and never printed.
// usage: [IMBO_WEB=http://localhost:5194] node web/app/tests/markdown.mjs <screenshot dir>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const crates = new URL('../../../crates/', import.meta.url).pathname;
const base = process.env.IMBO_WEB ?? 'http://localhost:5190';
const L = '/tmp/imbo-t';
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const checks = [];
// Spaces stay as they are: step 5 reports an indent.
const ok = (name, cond, detail = '') => {
  const line = `${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/[\n\t]+/g, ' ')}` : ''}`;
  checks.push(line);
  console.log(line);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const as = (who, ...args) =>
  execFileSync('sh', ['-c', `. ${crates}scripts/local-env.sh; IMBO_HOME=$L/${who} "$IMBO" "$@"`, 'sh', ...args], { encoding: 'utf8' });

const MD = [
  '**T668 bold** *slanted* ~~struck~~ `code()` <b>tag</b>',
  'second line',
  '',
  '# T668 heading',
  '- T668 item one',
  '- [T668 link](https://imbo.dev/docs)',
  '- [x] T668 done',
  '',
  '> T668 quoted',
  '',
  '```rust',
  'fn t668() -> u8 { 7 } // T668 note',
  '```',
  '',
  '| T668 name | n |',
  '|:--|--:|',
  '| T668 cell | 42 |',
  '',
  '---',
  '[T668 js](javascript:alert(1)) https://imbo.dev/a/__init__.py.',
].join('\n');
const MINE = '**T668 mine** `x`\n```ts\nconst t668: number = 7\n```';
const PLAIN = 'T668 plain &amp; kept\n    indented line\n\n\nafter two blank lines';
// One line of 160 characters, with spaces a wrapping block would break at.
const WIDE = `${`let t668_wide: Vec<u32> = vec![${Array.from({ length: 60 }, (_, i) => i).join(', ')}`.slice(0, 158)}];`;
const KEYWORD = '--semantic-color-syntax-keyword';
const COMMENT = '--semantic-color-syntax-comment';

// 前置: bob's Markdown message, from his terminal to alice's inbox (API-026).
as('bob', 'send', 'alice', MD);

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
// What is open when the highlighter's file is asked for.
let stage = 'the chat list';
const highlighter = [];
const consoleErrors = [];
const dialogs = [];
const away = { stubbed: [], refused: [] };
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
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await ctx.route(/^https?:\/\/(?!(localhost|127\.0\.0\.1)[:/])/, (r) => {
    const url = r.request().url();
    if (new URL(url).hostname !== 'imbo.dev') {
      away.refused.push(url);
      return r.abort();
    }
    away.stubbed.push(url);
    return r.fulfill({ contentType: 'text/html', body: '<title>stub</title>' });
  });
  ctx.on('dialog', (d) => {
    dialogs.push(`${d.type()}: ${d.message()}`);
    return d.dismiss();
  });
  // lib/highlight.ts from the dev server, highlight-<hash>.js in a build.
  ctx.on('request', (r) => /\/highlight[^/]*\.(ts|js)$/.test(new URL(r.url()).pathname) && highlighter.push({ url: r.url(), stage }));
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

  const shot = (n) => page.screenshot({ path: `${out}/tc-668-${n}.png` });
  const chat = (name) => page.getByRole('navigation', { name: 'Chats' }).getByRole('link', { name }).first();
  const article = (text) => page.locator('main article', { hasText: text }).first();
  /** The element that holds all of a message's text. */
  const body = (text) => article(text).locator('[data-body]');
  const composer = () => page.locator('textarea.composer');
  /**
   * The line under bob's name in the chat list, which takes a new message a moment after the thread does: once it has
   * `text`, or as it is 5 s on. Its text, and how many elements are in it.
   */
  const preview = async (text) => {
    const line = chat(/^bob/).locator('span.truncate.text-caption');
    for (let i = 0; i < 25 && !(await line.textContent()).includes(text); i++) await wait(200);
    // Its one element is the sender's name, which gives way to the text when the line is short.
    return line.evaluate((e) => ({ text: e.textContent, tags: e.querySelectorAll(':scope > :not(span:first-child)').length }));
  };
  /** Where `needle` is drawn in a message's text. */
  const rectOf = (text, needle) =>
    body(text).evaluate((el, needle) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); ) {
        const i = n.data.indexOf(needle);
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + needle.length);
        const b = r.getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      }
      throw new Error(`"${needle}" is not in the message`);
    }, needle);
  /** What a token comes to as `prop` of an element with nothing else on it; '' when the page has no such token. */
  const tokenAs = (prop, name) =>
    page.evaluate(
      ([prop, name]) => {
        const e = document.createElement('span');
        e.style.setProperty(prop, `var(${name})`);
        document.body.append(e);
        const c = getComputedStyle(e);
        const value = c.getPropertyValue(name).trim() && c.getPropertyValue(prop);
        e.remove();
        return value;
      },
      [prop, name]
    );
  /** The colours in a message's first code block: its first keyword and comment, the code around them, the block. */
  const painted = (text) =>
    body(text).evaluate((el) => {
      const of = (sel) => {
        const e = el.querySelector(sel);
        return e && { text: e.textContent, color: getComputedStyle(e).color };
      };
      const pre = getComputedStyle(el.querySelector('pre'));
      return { kw: of('pre .hljs-keyword'), comment: of('pre .hljs-comment'), plain: pre.color, bg: pre.backgroundColor };
    });
  /** Which side a message's bubble is on: how its column lines up, and how far its middle is from the pane's. */
  const side = (text) =>
    body(text).evaluate((el) => {
      const b = el.parentElement.getBoundingClientRect();
      const pane = el.closest('.scroll-pane').getBoundingClientRect();
      return { align: getComputedStyle(el.closest('[data-column]')).alignItems, off: Math.round(b.x + b.width / 2 - (pane.x + pane.width / 2)) };
    });
  /** Sideways room: [scrollWidth, clientWidth] of the page and of the pane the messages scroll in. */
  const widths = () =>
    page.evaluate(() => {
      const pane = document.querySelector('main article[data-message]').closest('.scroll-pane');
      return { page: [document.scrollingElement.scrollWidth, document.scrollingElement.clientWidth], pane: [pane.scrollWidth, pane.clientWidth] };
    });
  const fits = (w) => w.page[0] <= w.page[1] && w.pane[0] <= w.pane[1];
  const seen = {};

  await step('1 bob\'s message as Markdown: bold, italic, struck, code, a tag as text, heading, list, task, quote, code block, table, rule; none of the marks show', async () => {
    // For step 2: the list, then a chat with no code block in it, before the one that has one.
    await chat(/^bob/).waitFor();
    await wait(1000);
    stage = 'release-team';
    await chat(/release-team/).click();
    await page.locator('main article').first().waitFor();
    await wait(1000);
    stage = 'bob';
    await chat(/^bob/).click();
    await body('T668 bold').waitFor();
    seen.first = await preview('T668 bold');
    await article('T668 bold').scrollIntoViewIfNeeded();
    const s = await body('T668 bold').evaluate((el) => {
      const all = (sel) => [...el.querySelectorAll(sel)];
      const texts = (sel) => all(sel).map((e) => e.textContent);
      const type = (e) => `${getComputedStyle(e).fontSize} ${getComputedStyle(e).fontWeight}`;
      const p = el.querySelector(':scope > p');
      return {
        strong: texts('strong'),
        em: texts('em'),
        del: texts('del'),
        code: all('code').filter((c) => !c.closest('pre')).map((c) => c.textContent),
        b: all('b').length,
        first: p.innerText,
        headings: all('h1,h2,h3,h4,h5,h6').map((h) => `${h.tagName.toLowerCase()} ${h.textContent}`),
        type: { h1: type(el.querySelector('h1')), p: type(p) },
        items: all('ul > li').map((li) => `${li.textContent} (${li.querySelector('svg[role=img]')?.getAttribute('aria-label') ?? getComputedStyle(li).listStyleType})`),
        quote: texts('blockquote'),
        pre: all('pre').map((e) => ({ text: e.textContent, wrap: getComputedStyle(e).whiteSpace, bg: getComputedStyle(e).backgroundColor, font: getComputedStyle(e).fontFamily })),
        th: all('thead th').map((c) => `${c.textContent} (${getComputedStyle(c).textAlign})`),
        td: all('tbody tr').map((r) => [...r.children].map((c) => `${c.textContent} (${getComputedStyle(c).textAlign})`)),
        hr: all('hr').length,
        text: el.innerText,
      };
    });
    // The first line may wrap before the tag: "second line" is under the tag's end, back at the paragraph's left edge.
    const [top, tag, second] = [await rectOf('T668 bold', 'T668 bold'), await rectOf('T668 bold', '</b>'), await rectOf('T668 bold', 'second line')];
    const sunken = await tokenAs('background-color', '--semantic-color-surface-sunken');
    const mono = await tokenAs('font-family', '--semantic-typography-code-font-family');
    await shot('01');
    const marks = ['**', '~~', '# T668', '```', '*slanted*', '`code()`', '[x]', '> T668', '|', '---', '[T668 link]'].filter((m) => s.text.includes(m));
    const is = (got, want) => JSON.stringify(got) === JSON.stringify(want);
    check(
      {
        strong: is(s.strong, ['T668 bold']),
        em: is(s.em, ['slanted']),
        del: is(s.del, ['struck']),
        'inline code': is(s.code, ['code()']),
        'the tag is text, second line on a line of its own': s.b === 0 && s.first === 'T668 bold slanted struck code() <b>tag</b>\nsecond line' && second.y > tag.y && Math.abs(second.x - top.x) < 1,
        'heading, larger than the text and bold': is(s.headings, ['h1 T668 heading']) && parseFloat(s.type.h1) > parseFloat(s.type.p) && Number(s.type.h1.split(' ')[1]) >= 600,
        'two list items and a done task': is(s.items, ['T668 item one (disc)', 'T668 link (disc)', 'T668 done (Done)']),
        quote: is(s.quote, ['T668 quoted']),
        'code block: unwrapped, the code type, the sunken surface': s.pre.length === 1 && s.pre[0].text === 'fn t668() -> u8 { 7 } // T668 note' && s.pre[0].wrap === 'pre' && s.pre[0].bg === sunken && s.pre[0].font === mono,
        'table, second column to the right': is(s.th, ['T668 name (left)', 'n (right)']) && is(s.td, [['T668 cell (left)', '42 (right)']]),
        rule: s.hr === 1,
        'no marks in the text': !marks.length,
      },
      `strong ${s.strong}; em ${s.em}; del ${s.del}; code ${s.code}; first paragraph ${JSON.stringify(s.first)}, "second line" ${Math.round(second.y - tag.y)} px under "</b>"; ${s.headings} at ${s.type.h1}, text ${s.type.p}; li: ${s.items.join(', ')}; blockquote ${s.quote}; pre ${JSON.stringify(s.pre[0]?.text)} white-space ${s.pre[0]?.wrap}, ${s.pre[0]?.bg} (surface.sunken ${sunken}); th: ${s.th.join(', ')}; td: ${s.td.join(' / ')}; hr ${s.hr}; marks left in the text: ${marks.length ? marks.join(' ') : 'none'}`
    );
  });

  await step('2 the code takes the syntax colours, and the highlighter is fetched only once a chat with a code block is open', async () => {
    await body('T668 bold').locator('pre .hljs-keyword').first().waitFor();
    const c = await painted('T668 bold');
    const want = { kw: await tokenAs('color', KEYWORD), comment: await tokenAs('color', COMMENT) };
    await shot('02');
    const at = (where) => highlighter.filter((h) => h.stage === where).length;
    check(
      {
        'fn in the keyword colour': c.kw?.text === 'fn' && c.kw.color === want.kw && c.kw.color !== c.plain,
        'the comment in the comment colour': c.comment?.text === '// T668 note' && c.comment.color === want.comment && c.comment.color !== c.plain,
        'not asked for before bob\'s chat': at('the chat list') === 0 && at('release-team') === 0,
        'asked for in bob\'s chat': at('bob') >= 1,
      },
      `fn ${c.kw?.color}, ${KEYWORD} ${want.kw}; ${c.comment?.text} ${c.comment?.color}, ${COMMENT} ${want.comment}; code with no colour of its own ${c.plain}; requests for the highlighter: ${at('the chat list')} on the chat list, ${at('release-team')} in release-team, ${at('bob')} in bob's chat${highlighter[0] ? ` (${new URL(highlighter[0].url).pathname})` : ''}`
    );
  });

  await step('3 [text](https://…) opens in a new tab, [text](javascript:…) stays as written, the bare address is one link without its final .', async () => {
    const links = await body('T668 bold')
      .locator('a')
      .evaluateAll((as) => as.map((a) => ({ text: a.textContent, href: a.getAttribute('href'), target: a.target, rel: a.rel, next: a.nextSibling?.textContent ?? '' })));
    const last = body('T668 bold').locator(':scope > p').last();
    await last.scrollIntoViewIfNeeded();
    const written = await last.innerText();
    // A click where a person would try the javascript: one.
    const js = await rectOf('T668 bold', 'T668 js');
    await page.mouse.click(js.x + js.w / 2, js.y + js.h / 2);
    const [tab] = await Promise.all([ctx.waitForEvent('page'), body('T668 bold').getByRole('link', { name: 'T668 link' }).click()]);
    await tab.waitForLoadState();
    const opened = tab.url();
    await tab.close();
    await shot('03');
    const safe = (l) => l.target === '_blank' && l.rel.split(' ').includes('noopener');
    const [docs, bare] = links;
    check(
      {
        'two links': links.length === 2,
        'T668 link': docs?.text === 'T668 link' && docs.href === 'https://imbo.dev/docs' && safe(docs),
        'the new tab is the address, this page stays on the chat': opened === 'https://imbo.dev/docs' && (await body('T668 bold').isVisible()),
        'javascript: as written': written === '[T668 js](javascript:alert(1)) https://imbo.dev/a/__init__.py.',
        'the bare address whole, the . after it': bare?.text === 'https://imbo.dev/a/__init__.py' && bare.href === bare.text && safe(bare) && bare.next === '.',
        'no dialog': !dialogs.length,
      },
      `${JSON.stringify(links)}; new tab ${opened}; last paragraph ${JSON.stringify(written)}; dialogs ${dialogs.length}`
    );
  });

  await step('4 what I send from the box is drawn the same, on my side', async () => {
    await composer().fill(MINE);
    await composer().press('Enter');
    // The server's copy, in place of the one on its way.
    await page.locator('main article[data-message]', { hasText: 'T668 mine' }).waitFor();
    await body('T668 mine').locator('pre .hljs-keyword').first().waitFor();
    seen.mine = await preview('T668 mine');
    const s = await body('T668 mine').evaluate((el) => {
      const all = (sel) => [...el.querySelectorAll(sel)];
      return { strong: all('strong').map((e) => e.textContent), code: all('code').filter((c) => !c.closest('pre')).map((c) => c.textContent), pre: all('pre').map((e) => e.textContent), text: el.innerText };
    });
    const [mine, his] = [await side('T668 mine'), await side('T668 bold')];
    const [my, bobs] = [await painted('T668 mine'), await painted('T668 bold')];
    const kw = await tokenAs('color', KEYWORD);
    await shot('04');
    check(
      {
        strong: s.strong.join() === 'T668 mine',
        'inline code': s.code.join() === 'x',
        'code block': s.pre.join() === 'const t668: number = 7',
        'no marks in the text': !/\*\*|`/.test(s.text),
        'on the right, bob\'s on the left': mine.align === 'flex-end' && mine.off > 0 && his.align === 'flex-start' && his.off < 0,
        'const in the keyword colour': my.kw?.text === 'const' && my.kw.color === kw,
        'the code block in the colours it has on bob\'s side': my.bg === bobs.bg && my.plain === bobs.plain,
      },
      `strong ${s.strong}; code ${s.code}; pre ${JSON.stringify(s.pre)}; text ${JSON.stringify(s.text)}; column ${mine.align}, bubble's middle ${mine.off} px right of the pane's (bob's ${his.align}, ${his.off}); ${my.kw?.text} ${my.kw?.color}; code block ${my.bg} with ${my.plain}, on bob's side ${bobs.bg} with ${bobs.plain}`
    );
  });

  await step('5 a message with no marks: &amp; as written, the indent kept, the lines as sent with blank lines as one gap', async () => {
    as('bob', 'send', 'alice', PLAIN);
    await body('T668 plain').waitFor();
    const shown = await body('T668 plain').innerText();
    const m = await body('T668 plain').evaluate((el) => {
      const c = getComputedStyle(el);
      const pen = document.createElement('canvas').getContext('2d');
      pen.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
      pen.letterSpacing = c.letterSpacing;
      return { spaces: pen.measureText('    ').width, tags: [...el.querySelectorAll('*')].map((e) => e.tagName.toLowerCase()).join(' ') };
    });
    const [one, two, three] = [await rectOf('T668 plain', 'T668 plain'), await rectOf('T668 plain', 'indented line'), await rectOf('T668 plain', 'after two blank lines')];
    await shot('05');
    const merged = PLAIN.replace(/\n{3,}/g, '\n\n');
    const [indent, line, gap] = [two.x - one.x, two.y - one.y, three.y - two.y];
    check(
      {
        '&amp; as written': shown.includes('T668 plain &amp; kept'),
        'the indent, four spaces wide': shown.includes('\n    indented line') && Math.abs(indent - m.spaces) < 1,
        'the text as sent, the two blank lines as one': shown === merged,
        'one line of space where the blank lines are': Math.abs(gap - 2 * line) < 1,
      },
      `innerText ${JSON.stringify(shown)}; sent ${JSON.stringify(PLAIN)}; the same: ${shown === PLAIN}, the same with the two blank lines as one: ${shown === merged}; indent ${indent.toFixed(2)} px, four spaces ${m.spaces.toFixed(2)} px; second line ${line} px under the first, third ${gap} px under the second; elements: ${m.tags}`
    );
  });

  await step('6 the chat list and the line above the box show the text as written', async () => {
    const now = await preview('T668 plain');
    await article('T668 mine').locator('[data-body]').hover();
    await article('T668 mine').getByRole('button', { name: 'Reply', exact: true }).click();
    const bar = page.getByText(/^Replying to /);
    await bar.waitFor();
    const line = await bar.evaluate((e) => ({ text: e.textContent, tags: e.children.length }));
    await shot('06');
    await page.getByRole('button', { name: 'Stop replying' }).click();
    check(
      {
        'the list, bob\'s Markdown message the newest': seen.first.text.includes(MD.split('\n')[0]) && !seen.first.tags,
        'the list, mine the newest': seen.mine.text.includes(MINE.split('\n')[0]) && !seen.mine.tags,
        'the list now': now.text.includes(PLAIN.split('\n')[0]) && !now.tags,
        'the line above the box': line.text === `Replying to alice: ${MINE.replaceAll('\n', ' ')}` && !line.tags,
      },
      `list after step 1 ${JSON.stringify(seen.first.text)}; after step 4 ${JSON.stringify(seen.mine.text)}; now ${JSON.stringify(now.text)}; above the box ${JSON.stringify(line.text)}; elements in them: ${seen.first.tags + seen.mine.tags + now.tags + line.tags}`
    );
  });

  await step('7 Copy in the message\'s menu gives the text as written', async () => {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await article('T668 bold').locator('[data-body]').click({ button: 'right' });
    const items = await page.getByRole('menu').getByRole('menuitem').allInnerTexts();
    await shot('07');
    await page.getByRole('menu').getByRole('menuitem', { name: 'Copy' }).click();
    await page.getByText('Copied').waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    check({ 'the clipboard is what bob sent': copied === MD }, `menu ${items.join(' | ')}; clipboard ${copied.length} characters, what bob sent ${MD.length}, the same: ${copied === MD}; it starts ${JSON.stringify(copied.slice(0, 72))}`);
  });

  // The web page is dark only: index.html sets data-theme="dark", whatever the browser asks for. The light colours are
  // read with data-theme="light" on <html>, which is how the tokens change (brand/DESIGN.md), and put back after.
  await step('8 dark: fn is the dark keyword colour, and the light one is another', async () => {
    const read = async () => ({ fn: (await painted('T668 bold')).kw.color, token: await tokenAs('color', KEYWORD) });
    const shipped = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.emulateMedia({ colorScheme: 'dark' });
    await body('T668 bold').locator('pre').scrollIntoViewIfNeeded();
    const dark = await read();
    await shot('08');
    await page.emulateMedia({ colorScheme: 'light' });
    const asked = await read();
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    const light = await read();
    await shot('08-light');
    await page.evaluate((theme) => (theme ? (document.documentElement.dataset.theme = theme) : delete document.documentElement.dataset.theme), shipped);
    await page.emulateMedia({ colorScheme: null });
    check(
      {
        'dark: fn is the token': dark.fn === dark.token && dark.token !== '',
        'light: fn is the token': light.fn === light.token && light.token !== '',
        'the two differ': dark.fn !== light.fn,
      },
      `<html data-theme="${shipped}"> as served; browser set to dark: fn ${dark.fn}, token ${dark.token}; browser set to light: fn ${asked.fn}, token ${asked.token}; data-theme="light": fn ${light.fn}, token ${light.token}`
    );
  });

  await step('9 at 390×844 nothing scrolls sideways; a code line of 160 characters scrolls in its own block', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(page.url());
    await body('T668 bold').waitFor();
    const narrow = await widths();
    as('bob', 'send', 'alice', `\`\`\`rust\n${WIDE}\n\`\`\``);
    const pre = body('t668_wide').locator('pre');
    await pre.waitFor();
    await pre.scrollIntoViewIfNeeded();
    // Sized after it is drawn: the block names itself a region once it scrolls.
    await wait(500);
    await shot('09');
    const block = await pre.evaluate((p) => {
      const c = getComputedStyle(p);
      const w = [p.scrollWidth, p.clientWidth];
      p.scrollLeft = p.scrollWidth;
      const lines = (p.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)) / parseFloat(c.lineHeight);
      return { w, moved: p.scrollLeft, wrap: c.whiteSpace, lines, role: p.getAttribute('role'), name: p.getAttribute('aria-label'), tab: p.getAttribute('tabindex') };
    });
    const wide = await widths();
    check(
      {
        'before the long line: page and pane fit': fits(narrow),
        'the block is wider than it shows, on one line, and scrolls': block.w[0] > block.w[1] && block.moved > 0 && block.wrap === 'pre' && Math.round(block.lines) === 1,
        'with the long line: page and pane fit': fits(wide),
      },
      `scrollWidth/clientWidth before: page ${narrow.page.join('/')}, pane ${narrow.pane.join('/')}; the line is ${WIDE.length} characters; its block ${block.w.join('/')}, scrolled to ${block.moved}, ${block.lines.toFixed(1)} lines high, role ${block.role} "${block.name}" tabindex ${block.tab}; after: page ${wide.page.join('/')}, pane ${wide.pane.join('/')}`
    );
  });
} finally {
  await browser.close();
}
// Signing in asks for the account before there is one: 401 (as in bubbles.mjs).
const unexpected = consoleErrors.filter(([at, text]) => !(at === 'login' && /status of 401 /.test(text)));
console.log(unexpected.length ? '' : '\nno console errors');
for (const [at, text] of unexpected) console.log(`console error during ${at}: ${text}`);
for (const d of dialogs) console.log(`dialog: ${d}`);
console.log(`requests off this computer: ${away.stubbed.length} to imbo.dev answered by the stub (${[...new Set(away.stubbed)].join(', ')}), ${away.refused.length} refused${away.refused.length ? ` (${[...new Set(away.refused)].join(', ')})` : ''}`);
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`${failed} failed, ${unexpected.length} unexpected console errors, ${dialogs.length} dialogs`);
process.exit(failed || unexpected.length || dialogs.length ? 1 : 0);
