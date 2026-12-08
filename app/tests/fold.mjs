// RULE-034, RULE-036 (docs/DESIGN.md): a long text right at the fold, its text 16 lines and its last line too full for
// the time to follow it, settles: folded or not by its text alone, at a width that stays put. On the mock page
// (`npm run dev:mock`, port 5191, $IMBO_MOCK otherwise), as Dana in chat 2. The page's width is stepped until the text
// is 16 lines with the time on a 17th; at those widths and two others, for 2 s, the text must not fold or unfold and
// the bubble's width must not be set again, and the text is folded only when it is over 16 lines without the time.
// Prints PASS/FAIL per width with what it measured, then any console errors.
// usage: [IMBO_MOCK=http://localhost:5191] node web/app/tests/fold.mjs <screenshot dir>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const { chromium } = await import(`${execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()}/playwright/index.mjs`);
const mock = process.env.IMBO_MOCK ?? 'http://localhost:5191';
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const checks = [];
const ok = (name, cond, detail = '') => {
  const line = `${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ')}` : ''}`;
  checks.push(line);
  console.log(line);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// As the message in the report was: a lead line, a numbered list with some items over two lines, then sentences, as
// many characters of them as put the text at the fold.
const LEAD = [
  '今天下午的发布按下面的顺序走，每一步做完请在群里回一句，出了问题先停下来再说：',
  '',
  '1. 先在预发环境跑一遍全量回归，确认登录、发消息、传文件三条主流程都没有报错。',
  '2. 备份数据库。',
  '3. 把新版本的服务端镜像推到镜像仓库，打上今天的日期标签，并且在部署记录里写清楚这次改了哪些接口、哪些字段是新加的。',
  '4. 灰度百分之十的流量。',
  '5. 盯二十分钟错误率，同时看一眼客户端上报的崩溃数量有没有变化。',
  '6. 没问题就放到百分之五十，同时观察数据库连接数和消息队列的积压情况，任何一项超过平时的两倍就回滚到上一个版本。',
  '7. 全量。',
  '8. 更新状态页。',
].join('\n');
const END = '整个过程预计一个半小时左右，期间不要合并新的代码到主干。如果有紧急修复需要上线，请先在群里说一声，我们一起评估要不要插队处理，谢谢大家配合。'.repeat(4);
const textOf = (n) => `${LEAD}\n\n${END.slice(0, n)}`;
const FOLD_OVER = 16;

const consoleErrors = [];
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  await page.goto(mock + '/login');
  await page.getByRole('button', { name: 'Demo' }).click();
  await page.getByRole('button', { name: 'Skip sign-in as Dana' }).click();
  await page.waitForURL('**/chats');
  await page.goto(mock + '/chats/2');
  const box = page.locator('main textarea');
  const sent = page.locator('main article[data-message]');
  await box.waitFor();
  const send = async (text) => {
    const before = await sent.count();
    await box.fill(text);
    await box.press('Enter');
    await page.waitForFunction((n) => document.querySelectorAll('main article[data-message]').length > n, before);
    return sent.last();
  };
  // Counts, from here on, each time a text folds or unfolds and each time a bubble's width is set.
  await page.evaluate(() => {
    window.__flips = 0;
    window.__fits = 0;
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.attributeName === 'data-folded') window.__flips++;
        else if (r.target.querySelector?.(':scope > [data-body]')) window.__fits++;
      }
    }).observe(document.querySelector('main'), { attributes: true, subtree: true, attributeFilter: ['data-folded', 'style'] });
  });
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  // A message's text with its last paragraph `n` characters of END (all of it when null), in a hidden copy as wide as
  // the text in its bubble or, `widest`, as wide as the bubble may be: how many lines it takes without the time, and
  // with the time after its last word.
  const LINES = (a, { n, widest, end }) => {
    const md = a.querySelector('[data-body]');
    const bubble = md.parentElement;
    const lh = parseFloat(getComputedStyle(md).lineHeight);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const col = a.querySelector(':scope > div');
    const width = widest ? Math.min(col.clientWidth - 3 * rem, 42 * rem) - (bubble.offsetWidth - md.clientWidth) : md.clientWidth;
    const linesOf = (withTime) => {
      const copy = md.cloneNode(true);
      copy.removeAttribute('data-body');
      copy.removeAttribute('data-folded');
      copy.querySelectorAll('[data-stamp]').forEach((s) => s.remove());
      if (n !== null) copy.lastElementChild.textContent = end.slice(0, n);
      if (withTime) {
        let last = copy.lastElementChild;
        while (/^(OL|UL|BLOCKQUOTE|LI)$/.test(last.tagName) && last.lastElementChild) last = last.lastElementChild;
        last.append(bubble.querySelector('[data-stamp]').cloneNode(true));
      }
      copy.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${width}px;max-height:none;overflow:visible`;
      bubble.append(copy);
      const lines = Math.round(copy.scrollHeight / lh);
      copy.remove();
      return lines;
    };
    return [linesOf(false), linesOf(true)];
  };
  const linesOf = (a, n, widest) => a.evaluate(new Function('a', 'o', `return (${LINES})(a, o)`), { n, widest, end: END });

  const probe = await send(textOf(20));
  let edge = 0;
  for (const w of [1440, 1200, 1024]) {
    await page.setViewportSize({ width: w, height: 900 });
    await frames();
    // How much of END puts the text at 16 lines, and at 17 with the time, in a bubble as wide as it may be.
    const fits = [];
    for (let n = 1; n <= END.length; n++) {
      const [lines, withTime] = await linesOf(probe, n, true);
      if (lines === FOLD_OVER && withTime === FOLD_OVER + 1) fits.push(n);
      if (lines > FOLD_OVER) break;
    }
    if (!fits.length) {
      ok(`${w} px`, false, 'no length of the last paragraph puts the text at the fold');
      continue;
    }
    const a = await send(textOf(fits[Math.floor(fits.length / 2)]));
    await wait(500);
    await page.evaluate(() => ((window.__flips = 0), (window.__fits = 0)));
    await wait(2000);
    const [flips, fits2s] = await page.evaluate(() => [window.__flips, window.__fits]);
    const [lines, withTime] = await linesOf(a, null, false);
    if (lines === FOLD_OVER && withTime === FOLD_OVER + 1) edge++;
    // Every text sent so far, at this width: folded exactly when it is over 16 lines without the time.
    const texts = page.locator('main article[data-message]', { hasText: LEAD.slice(0, 10) });
    const wrong = [];
    let folded = 0;
    for (const t of await texts.all()) {
      const [n] = await linesOf(t, null, false);
      const f = await t.locator('[data-body]').evaluate((md) => md.hasAttribute('data-folded'));
      folded += f;
      if (f !== n > FOLD_OVER) wrong.push(`${n} lines ${f ? 'folded' : 'whole'}`);
    }
    ok(
      `${w} px, ${fits[Math.floor(fits.length / 2)]} characters after the list`,
      flips === 0 && fits2s === 0 && !wrong.length,
      `in 2 s: ${flips} folds or unfolds, ${fits2s} bubble widths set; this one ${lines} lines without the time, ${withTime} with it; ` +
        `${await texts.count()} texts, ${folded} folded${wrong.length ? `, wrong: ${wrong.join(', ')}` : ''}`
    );
    // The page, not the message: a message that keeps changing never holds still for its own picture.
    await page.screenshot({ path: `${out}/fold-${w}.png` });
  }
  ok('a text sat right at the fold', edge > 0, `${edge} of 3 widths`);
} finally {
  await browser.close();
}
const failed = checks.filter((c) => c.startsWith('FAIL')).length;
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
if (consoleErrors.length) console.log(`console errors:\n${consoleErrors.join('\n')}`);
process.exit(failed || consoleErrors.length ? 1 : 0);
