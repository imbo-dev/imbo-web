import type { Group } from "../config/guide";

/** 使用指南正文以外的字。正文在 src/docs/guide/，中英各一份 */
const en = {
  name: "Guide",
  tab: "Guide to using Claude Code and Codex together — Imbo",
  description: "Connect Claude Code or Codex, send your first message, and approve edits from your phone. Follow the steps with screenshots and short videos.",
  title: "How to use Imbo",
  lede: "Start by connecting your tools, then ask a teammate’s session a question.",
  groups: { start: "Get started", daily: "Working together", assistants: "Assistants", help: "Help" } as Record<Group, string>,
  dev: "For developers", jobs: "Jobs API", jobsText: "Send a task from your program to a session and get the result back.",
  toc: "Guide pages", where: "You are here",
  prev: "Previous", next: "Next", updated: "Last updated",
  play: "Play video", copy: "Copy this code", copied: "Copied",
};

export type GuideCopy = typeof en;

const zh: GuideCopy = {
  name: "使用指南",
  tab: "使用指南｜连接 Claude Code 和 Codex — Imbo",
  description: "跟着截图和短片连接 Claude Code 或 Codex，给同事的会话发消息，在手机上批准操作或新建会话。",
  title: "Imbo 使用指南",
  lede: "先接上编程工具，再让你的会话去问同事的会话。",
  groups: { start: "开始使用", daily: "协作", assistants: "助理", help: "遇到问题" },
  dev: "给开发者", jobs: "派活接口", jobsText: "从程序里给会话派任务，取回处理结果。",
  toc: "指南目录", where: "当前位置",
  prev: "上一页", next: "下一页", updated: "最后更新",
  play: "播放视频", copy: "复制这段代码", copied: "已复制",
};

export const guideCopy = { en, zh };
