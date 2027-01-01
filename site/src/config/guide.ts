/** 使用指南有哪些页、怎么分组、先后顺序。文件名就是网址的最后一段，正文在 src/docs/guide/<名字>.{en,zh}.md。
    左边的目录、页尾的上一页下一页、总览页和 sitemap 都从这里来 */
export const guide = [
  { id: "start", pages: ["install", "first-message"] },
  { id: "daily", pages: ["ask-a-teammate", "approve-from-phone", "start-from-phone", "channels", "topics"] },
  { id: "assistants", pages: ["connect-dot", "connect-grok-bot", "connect-duet"] },
  { id: "help", pages: ["troubleshooting"] },
] as const;

export type Group = (typeof guide)[number]["id"];
export const slugs: string[] = guide.flatMap((g) => [...g.pages]);
