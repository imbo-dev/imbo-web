/** 中文在哪里可以换行。浏览器只会逐字断，「美元」会断成「美／元」；这里先分词，再把粘着的虚词、量词并回去。构建时用，不进浏览器 */
const words = new Intl.Segmenter("zh", { granularity: "word" });
const CJK = /[\u4e00-\u9fff]/, CLOSE = /^[，。、；：？！）」』》…·%]/, OPEN = /[（「『《#]$/;
/** 单个字，跟着前一个词走 */
const TAIL = "的了着过地得们上下里中内外前后时吗呢吧啊完到好来去回进出起成住掉给个台条次天月年日元种处轮份句号半人群些";
/** 单个字，跟着后一个词走 */
const HEAD = "在把被从给和跟与对向不没也都就再还很太最每这那哪一两几各又才只要能会可已更等打让叫请先前第你我他它谁想用按到是有别去来改跑走够";
/** 词典不认识、会被切开的词 */
const TERMS = ["灰度", "服务器", "数据库", "收据页", "结账页", "商品页", "购物车", "文件夹", "优惠券", "邮件服务器", "命令行", "桌面端", "端到端", "登录码", "联系人", "陌生人", "下周三", "不过期", "一轮活", "自成一体", "不了单", "停用时间", "第一句话", "混着用", "怎么办", "够不到", "看得到", "冒充不了", "合进去", "开话题", "帮我看"];
/** 「这个」「哪台」「你在」这类，跟着后一个词走 */
const PAIR = /^([这那哪每一两几][个条台次种句份位]|[你我他它谁]在)$/;

/** long 是词组最多攒到几个字：7 按意思断，2 差不多就是一个一个词 */
export function phrases(text: string, long = 7): string[] {
  if (!CJK.test(text)) return [text];
  const cuts: number[] = []; let from = 0, last = "";
  for (const { segment: s, index: i } of words.segment(text)) {
    const now = text.slice(from, i), one = s.length === 1 && CJK.test(s), was = last.length === 1 && CJK.test(last);
    const inside = TERMS.some((w) => { const k = text.lastIndexOf(w, i - 1); return k >= 0 && k + w.length > i; });
    const stick = !now || inside || CLOSE.test(s) || OPEN.test(now) || /^\s+$/.test(s) || /\s$/.test(now) || (/[!-~]$/.test(now) && /^[!-~]/.test(s))
      || (!/[，。、；：？！]$/.test(now) && ((one && TAIL.includes(s)) || /^的/.test(s) || (now.length < long && ((was && HEAD.includes(last)) || PAIR.test(last) || (was && /^[一几两]/.test(s)) || /\d$/.test(now) || (one && was)))));
    if (!stick) { cuts.push(i); from = i; }
    last = s;
  }
  return [0, ...cuts].map((c, k) => text.slice(c, cuts[k]));
}
