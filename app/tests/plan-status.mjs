// TC-723 (docs/TEST.md): the plan status at the foot of the rail, its end date on a second line. Steps 1–3 run on the mock
// page (`npm run dev:mock`, port 5191); steps 4–6 against the local test server with billing on (§3「开计费」), the page on
// http://localhost:5190 (`npm run dev`). Prints PASS/FAIL per step with the measured widths, and any console errors.
// Codes are read from $L/server.log and never printed.
// usage: node web/app/tests/plan-status.mjs <screenshot dir>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const root = new URL('../../../', import.meta.url).pathname;
const base = 'http://localhost:5190';
const mock = 'http://localhost:5191';
const L = '/tmp/imbo-t';
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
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
const serverCmd = (args, env = {}) => execFileSync(`${root}crates/target/debug/imbo-server`, args, { encoding: 'utf8', env: { ...process.env, IMBO_DATA_DIR: `${L}/server`, ...env } });

let current = 'mock';
const consoleErrors = [];
const expected = { 'login alice': /status of 401 / };
const browser = await chromium.launch();
const step = async (id, fn) => {
  current = id;
  try {
    await fn();
  } catch (e) {
    ok(id, false, e.message.split('\n')[0]);
  }
};
const context = async (opts, cookies) => {
  const ctx = await browser.newContext({ locale: 'en-US', timezoneId: 'Asia/Shanghai', viewport: { width: 1440, height: 900 }, ...opts, ...(cookies && { storageState: { cookies, origins: [] } }) });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push([current, m.text()]));
  page.on('pageerror', (e) => consoleErrors.push([current, `pageerror: ${e.message}`]));
  return page;
};

/**
 * The plan status link at the foot of the rail: its lines, title and aria-label, the rail's width, the link's inner width,
 * each line's width and whether it sits on one line; with `worst`, the widest end date of all twelve months put into the
 * date line in turn: this year as month and day 28, another year as 2036, and (only measured) month and 2036.
 */
const rail = async (page, worst = false) => {
  const link = page.locator('a[href="/account"][title]');
  await link.waitFor();
  await wait(300);
  return link.evaluate((a, worst) => {
    const spans = [...a.querySelectorAll('span')];
    const line = (s) => {
      const r = s.getBoundingClientRect();
      return { text: s.textContent, w: +r.width.toFixed(1), one: r.height <= parseFloat(getComputedStyle(s).lineHeight) * 1.2, scroll: s.scrollWidth };
    };
    const res = { lines: spans.map(line), title: a.title, label: a.getAttribute('aria-label'), rail: a.closest('nav').getBoundingClientRect().width, inner: a.clientWidth, color: spans.map((s) => getComputedStyle(s).color), size: spans.map((s) => getComputedStyle(s).fontSize) };
    if (worst && spans[1]) {
      const s = spans[1];
      const keep = s.textContent;
      const lang = document.documentElement.lang?.startsWith('zh') ? 'zh-CN' : 'en-US';
      const widest = (opts, year, day) =>
        Array.from({ length: 12 }, (_, m) => {
          s.textContent = new Date(year, m, day).toLocaleDateString(lang, opts);
          return { text: s.textContent, w: +s.getBoundingClientRect().width.toFixed(1) };
        }).sort((x, y) => y.w - x.w)[0];
      res.worst = { sameYear: widest({ month: 'short', day: 'numeric' }, new Date().getFullYear(), 28), otherYear: widest({ year: 'numeric' }, 2036, 1), monthYear: widest({ month: 'short', year: 'numeric' }, 2036, 1) };
      s.textContent = keep;
    }
    return res;
  }, worst);
};
const fits = (r) => r.rail === 72 && r.lines.every((l) => l.one && l.w <= r.inner && l.scroll <= r.inner) && (!r.worst || (r.worst.sameYear.w <= r.inner && r.worst.otherYear.w <= r.inner));
const show = (r) =>
  `rail ${r.rail}, inner ${r.inner}; ${r.lines.map((l) => `"${l.text}" ${l.w}${l.one ? '' : ' (wraps)'}`).join(' / ')}; title "${r.title}"` +
  (r.worst ? `; widest "${r.worst.sameYear.text}" ${r.worst.sameYear.w}, "${r.worst.otherYear.text}" ${r.worst.otherYear.w}, measured only "${r.worst.monthYear.text}" ${r.worst.monthYear.w}` : '');
const shoot = (page, name) => page.screenshot({ path: `${out}/${name}.png`, clip: { x: 0, y: 900 - 200, width: 260, height: 200 } });
const fmt = (at, lang, opts) => new Date(at).toLocaleDateString(lang, { timeZone: 'Asia/Shanghai', ...opts });

try {
  // Steps 1–3: the mock page, Plan set to "ending" (12 days from the page's today). This year on today's date; another year
  // with the page's clock at Dec 25, 2026, so the end falls on Jan 6, 2027. The page is dark only (index.html).
  const mockRail = async (lang, today) => {
    const page = await context({ locale: lang });
    if (today) await page.clock.setFixedTime(today);
    await page.goto(mock + '/login');
    await page.getByRole('button', { name: 'Demo' }).click();
    await page.getByRole('button', { name: 'Skip sign-in as Dana' }).click();
    await page.waitForURL('**/chats');
    await page.getByRole('button', { name: 'Demo' }).click();
    await page.getByRole('radio', { name: 'ending', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.locator('a[href="/account"][title]').waitFor();
    return page;
  };
  const dec25 = new Date('2026-12-25T10:00:00+08:00');
  const cases = [
    ['TC-723 #1', 'en-US', null],
    ['TC-723 #2', 'en-US', dec25],
    ['TC-723 #3', 'zh-CN', null],
    ['TC-723 #3', 'zh-CN', dec25],
  ];
  for (const [id, lang, today] of cases) {
    await step(id, async () => {
      const en = lang === 'en-US';
      const page = await mockRail(lang, today);
      const r = await rail(page, true);
      await shoot(page, `${id.split('#')[1]}-${today ? 'other' : 'same'}-year-${lang.slice(0, 2)}`);
      const end = new Date(+(today ?? new Date()) + 12 * 86_400_000);
      const date = today ? fmt(end, lang, { year: 'numeric' }) : fmt(end, lang, { month: 'short', day: 'numeric' });
      const long = fmt(end, lang, { month: 'short', day: 'numeric', year: 'numeric' });
      const sentence = en ? `Ends ${long}` : `${long} 结束`;
      ok(
        `${id} mock, ${en ? 'English' : 'Chinese'}, end ${today ? 'in another year' : 'this year'}: "${en ? 'Ends' : '到期'}" over "${date}", one line each, same colour and size, inside the 72 px rail; title and aria-label "${sentence}"`,
        r.lines.length === 2 && r.lines[0].text === (en ? 'Ends' : '到期') && r.lines[1].text === date && r.title === sentence && r.label === sentence && r.color[0] === r.color[1] && r.size[0] === r.size[1] && fits(r),
        `${show(r)}; colours ${r.color.join(' / ')}; sizes ${r.size.join(' / ')}`,
      );
      await page.context().close();
    });
  }

  if (process.argv[3] === 'mock') throw new Error('mock only');

  // Steps 4–6: the local server. alice's trial ends (aged 31 days), then a 3650-day gift.
  const ids = Object.fromEntries(fs.readFileSync(`${L}/ids.tsv`, 'utf8').trim().split('\n').map((l) => l.split(/\s+/)));
  const page = await context({});
  current = 'login alice';
  await page.goto(base + '/login');
  const before = codeLines('alice@imbo.test').length;
  await page.getByLabel('Email').fill('alice@imbo.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Check your email').waitFor();
  await page.keyboard.type(await codeFor('alice@imbo.test', before));
  await page.waitForURL('**/chats');
  const { cookies } = await page.context().storageState();

  await step('TC-723 #4', async () => {
    const r = await rail(page);
    await shoot(page, '4-trial');
    ok('TC-723 #4 alice in her trial: one line "<n>d trial", no date line', r.lines.length === 1 && /^\d+d trial$/.test(r.lines[0].text) && /^Trial: \d+ days left$/.test(r.title), show(r));
  });
  let until;
  await step('TC-723 #5', async () => {
    serverCmd(['dev', 'age-account', ids.alice, '--days', '31']);
    const pg = fs.readFileSync(`${L}/server/pg/pgdata/postmaster.pid`, 'utf8').split('\n')[3].trim();
    const said = serverCmd(['billing', 'gift', ids.alice, '3650'], { DATABASE_URL: `postgres://postgres@127.0.0.1:${pg}/postgres`, IMBO_MAIL_LOG_ONLY: '1' }).trim();
    await page.reload();
    const b = await page.evaluate(() => fetch('/v1/billing').then((r) => r.json()));
    until = b.subscription?.paid_until;
    const r = await rail(page, true);
    await shoot(page, '5-gift-en-light');
    const date = fmt(until, 'en-US', { year: 'numeric' });
    const sentence = `Ends ${fmt(until, 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    ok(
      `TC-723 #5 after a 3650-day gift: "Ends" over "${date}" inside the rail; title and aria-label "${sentence}"`,
      /3650 more day\(s\) as a gift/.test(said) && b.subscription?.provider === 'gift' && r.lines.length === 2 && r.lines[0].text === 'Ends' && r.lines[1].text === date && r.title === sentence && r.label === sentence && fits(r),
      `${said.replace(/\d{8}/, '<id>')}; ${b.subscription?.status} ${until}; ${show(r)}`,
    );
  });
  await step('TC-723 #6', async () => {
    const p = await context({ locale: 'zh-CN', colorScheme: 'dark' }, cookies);
    await p.goto(base + '/chats');
    const r = await rail(p, true);
    await shoot(p, '6-gift-zh-dark');
    const date = fmt(until, 'zh-CN', { year: 'numeric' });
    const sentence = `${fmt(until, 'zh-CN', { month: 'short', day: 'numeric', year: 'numeric' })} 结束`;
    ok(`TC-723 #6 in Chinese, dark: "到期" over "${date}"; title and aria-label "${sentence}"`, r.lines.length === 2 && r.lines[0].text === '到期' && r.lines[1].text === date && r.title === sentence && r.label === sentence && fits(r), show(r));
    await p.context().close();
  });
} catch (e) {
  if (e.message !== 'mock only') ok(current, false, e.message.split('\n')[0]);
} finally {
  await browser.close();
}
const unexpected = consoleErrors.filter(([at, text]) => !expected[at]?.test(text));
for (const [at, text] of unexpected) console.log(`console error during ${at}: ${text}`);
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`${failed} failed, ${unexpected.length} unexpected console errors`);
process.exit(failed || unexpected.length ? 1 : 0);
