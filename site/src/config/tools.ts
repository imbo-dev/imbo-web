/** 能接的编程工具。键盘那一屏、结构化数据、llms.txt 都从这里取；加一个、去一个只改这里。
    live 为 false 的不出现在页面上。页面文案不写总数 */
export interface Tool { id: string; name: string; icon: string; live: boolean; /** 键帽上写的，名字太长时用 */ key?: string }

export const tools: Tool[] = [
  { id: "claude", name: "Claude Code", icon: "claudecode-color", live: true },
  { id: "codex", name: "Codex", icon: "openai", live: true },
  { id: "cursor", name: "Cursor", icon: "cursor", live: true },
  { id: "opencode", name: "opencode", icon: "opencode", live: true },
  { id: "copilot", name: "GitHub Copilot CLI", key: "Copilot CLI", icon: "githubcopilot", live: true },
  { id: "antigravity", name: "Antigravity", icon: "antigravity-color", live: true },
  { id: "kimi", name: "Kimi Code", icon: "kimi-color", live: true },
  { id: "minimax", name: "MiniMax Code", icon: "minimax-color", live: true },
  { id: "pi", name: "pi", icon: "pi", live: true },
  { id: "zcode", name: "ZCode", icon: "zai", live: true },
  { id: "hermes", name: "Hermes Agent", icon: "hermesagent", live: true },
  { id: "deepseek", name: "DeepSeek Harness", icon: "deepseek-color", live: true },
  { id: "grok", name: "Grok Build", icon: "grok", live: true },
  { id: "qwen", name: "Qwen Code", icon: "qwen-color", live: true },
  { id: "ohmypi", name: "Oh My Pi", icon: "ohmypi-color", live: true },
  { id: "codebuddy", name: "CodeBuddy Code", icon: "codebuddy-color", live: true },
  { id: "commandcode", name: "Command Code", icon: "commandcode", live: true },
  { id: "codewhale", name: "Codewhale", icon: "codewhale-color", live: true },
  // 2.0 正在接的：接完一个，把 live 改成 true
  { id: "cline", name: "Cline CLI", icon: "cline", live: false },
];
export const live = tools.filter((t) => t.live);

const files = import.meta.glob<string>("../brand/tools/*.svg", { query: "?url", import: "default", eager: true });
export const icon = (id: string): string => files[`../brand/tools/${byId(id).icon}.svg`]!;
export const byId = (id: string): Tool => tools.find((t) => t.id === id)!;
