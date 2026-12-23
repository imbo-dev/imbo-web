/** 接入说明那一页上正文以外的字。正文在 src/docs/，中英各一份 */
const en = {
  toc: "On this page",
  find: "Search this page",
  clear: "Clear the search",
  /** 大括号里的由脚本填 */
  none: "Nothing on this page matches “{q}”.",
  count: "{n} matches",
  langs: "Language of the code",
  copy: "Copy this code",
  copied: "Copied",
  failed: "Couldn’t copy it. It’s selected now, so your copy shortcut works.",
  agent: "Or hand it to your agent",
  /** 复制给 agent 的那句话，页面上也原样写出来 */
  line: "Read https://imbo.dev/docs/jobs.md, then add Imbo jobs to this project.",
  copyLine: "Copy",
  updated: "Last updated",
  md: "Read it as Markdown",
  /** 纯文本版的最后一行 */
  web: "This guide as a web page: https://imbo.dev/docs/jobs",
};

export type DocCopy = typeof en;

const zh: DocCopy = {
  toc: "目录",
  find: "在这一页里找",
  clear: "清空",
  none: "这一页里没有「{q}」。",
  count: "找到{n}处",
  langs: "代码用哪种语言写",
  copy: "复制这段代码",
  copied: "已复制",
  failed: "没能复制。这段代码已经选中了，按复制的快捷键就行。",
  agent: "也可以直接交给你的agent",
  line: "先读 https://imbo.dev/zh/docs/jobs.md 这份\u2060说明，再给这个项目接上Imbo的派活接口。",
  copyLine: "复制",
  updated: "最后更新",
  md: "看Markdown版",
  web: "这份说明的网页版：https://imbo.dev/zh/docs/jobs",
};

export const docs = { en, zh };
