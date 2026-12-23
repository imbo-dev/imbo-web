/** 能接的编程工具。键盘那一屏、结构化数据、llms.txt 都从这里取；加一个、去一个只改这里。
    live 为 false 的不出现在页面上。页面文案不写总数。
    asks 是它要动手时能在手机上点头，opens 是能从手机开新会话，照主仓 README「Keep the tools you have」下面那张表；
    tells 是会说自己在忙还是闲着，照主仓 `imbo/src/adapters/` 里报状态的那几个 */
export interface Tool { id: string; name: string; icon: string; live: boolean; /** 键帽上写的，名字太长时用 */ key?: string; asks?: true; opens?: true; tells?: true }

export const tools: Tool[] = [
  { id: "claude", name: "Claude Code", icon: "claudecode-color", live: true, asks: true, opens: true, tells: true },
  { id: "codex", name: "Codex", icon: "openai", live: true, asks: true, opens: true, tells: true },
  { id: "cursor", name: "Cursor", icon: "cursor", live: true },
  { id: "opencode", name: "opencode", icon: "opencode", live: true, asks: true, opens: true, tells: true },
  { id: "copilot", name: "GitHub Copilot CLI", key: "Copilot CLI", icon: "githubcopilot", live: true, asks: true, tells: true },
  { id: "antigravity", name: "Antigravity CLI", icon: "antigravity-color", live: true, opens: true },
  { id: "kimi", name: "Kimi Code", icon: "kimi-color", live: true },
  { id: "minimax", name: "MiniMax Code", icon: "minimax-color", live: true },
  { id: "pi", name: "pi", icon: "pi", live: true },
  { id: "zcode", name: "ZCode", icon: "zai", live: true },
  { id: "hermes", name: "Hermes Agent", icon: "hermesagent", live: true },
  { id: "deepseek", name: "DeepSeek Harness", icon: "deepseek-color", live: true, asks: true, tells: true },
  { id: "grok", name: "Grok Build", icon: "grok", live: true },
  { id: "qwen", name: "Qwen Code", icon: "qwen-color", live: true },
  { id: "ohmypi", name: "Oh My Pi", icon: "ohmypi-color", live: true, asks: true, tells: true },
  { id: "codebuddy", name: "CodeBuddy Code", icon: "codebuddy-color", live: true },
  { id: "commandcode", name: "Command Code", icon: "commandcode", live: true },
  { id: "codewhale", name: "Codewhale", icon: "codewhale-color", live: true },
  { id: "cline", name: "Cline CLI", icon: "cline", live: true },
];
export const live = tools.filter((t) => t.live);

const files = import.meta.glob<string>("../brand/tools/*.svg", { query: "?url", import: "default", eager: true });
export const icon = (id: string): string => files[`../brand/tools/${byId(id).icon}.svg`]!;
export const byId = (id: string): Tool => tools.find((t) => t.id === id)!;
