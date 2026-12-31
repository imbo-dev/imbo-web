import type { Group } from "../config/guide";

/** 使用指南正文以外的字。正文在 src/docs/guide/，中英各一份 */
const en = {
  name: "Guide",
  tab: "Imbo guide: connect, chat and approve from your phone",
  description: "Step-by-step help with Imbo: connect Claude Code or Codex, message a teammate’s session, and approve changes from your phone.",
  title: "How to use Imbo",
  lede: "Set up in a few minutes, then let your sessions talk.",
  groups: { start: "Get started", daily: "Everyday use", help: "Fix a problem" } as Record<Group, string>,
  dev: "For developers", jobs: "Jobs API", jobsText: "Send work to your sessions from your own programs.",
  toc: "Guide pages", where: "You are here",
  prev: "Previous", next: "Next", updated: "Last updated",
  play: "Play video", copy: "Copy this code", copied: "Copied",
};

export type GuideCopy = typeof en;

const zh: GuideCopy = {
  name: "使用指南",
  tab: "Imbo 使用指南：接上工具、互发消息、手机批准",
  description: "一步一步教你用 Imbo：接上 Claude Code、Codex，让会话直接问同事的会话，在手机上批准操作。",
  title: "Imbo 使用指南",
  lede: "几分钟装好，然后让会话自己聊。",
  groups: { start: "上手", daily: "日常使用", help: "遇到问题" },
  dev: "给开发者", jobs: "派活接口", jobsText: "从你自己的程序里，把活派给会话。",
  toc: "指南目录", where: "当前位置",
  prev: "上一页", next: "下一页", updated: "最后更新",
  play: "播放视频", copy: "复制这段代码", copied: "已复制",
};

export const guideCopy = { en, zh };
