/** 最新那次发布里有什么，下载页上的版本和大小从这里来。构建时取一份，页面上写明是哪天的：GitHub 不让别的网站的脚本读这几个文件。
    读不到的留空，页面上那一项就不写。换了新版本以后重新构建一次，页面才跟着变 */
import { links } from "./links";

export interface Build { version?: string; bytes?: number }

/** 验收时用环境变量 IMBO_RELEASES 换成本机的假发布 */
const from: string = import.meta.env.IMBO_RELEASES ?? `${links.latest}/download`;
const ask = (url: string, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r : null), () => null);
const json = <T>(url: string): Promise<T | null> => ask(url).then((r) => r?.json() ?? null).catch(() => null);
const size = async (file: string) => Number((await ask(`${from}/${file}`, { method: "HEAD" }))?.headers.get("content-length")) || undefined;

const [version, desk, droid, zip, apk, mac, linux, winArm, winX64, winAppArm, winAppX64, store] = await Promise.all([
  ask(`${from}/version`).then((r) => r?.text()).catch(() => undefined),
  json<{ version: string; builds: Record<string, { size: number }> }>(`${from}/desktop.json`), json<{ version: string; size: number }>(`${from}/android.json`),
  size("Imbo-macos-aarch64.zip"), size("Imbo-android.apk"), size("imbo-macos-aarch64.tar.gz"), size("imbo-linux-x86_64.tar.gz"), size("imbo-windows-aarch64.tar.gz"), size("imbo-windows-x86_64.tar.gz"), size("Imbo-windows-aarch64.exe"), size("Imbo-windows-x86_64.exe"),
  json<{ results: { version: string; fileSizeBytes: string }[] }>("https://itunes.apple.com/lookup?bundleId=dev.imbo.app"),
]);
const app = store?.results[0], cli = version?.trim().replace(/^v/, "") || undefined;

// 部署的人在终端里看得见：少了哪样，页面上就不写哪样
const lack = [!version && "命令行的版本", !zip && "桌面端的包", !apk ? "安卓包" : !droid && "安卓的版本", !(winArm && winX64) && "Windows 的命令行", !(winAppArm && winAppX64) && "Windows 的桌面端"].filter(Boolean);
if (lack.length) console.warn(`下载页：${from} 里没读到${lack.join("、")}`);

export const release = {
  /** 取的是哪天的 */
  on: new Date(),
  /** 没有这个包时是 null，下载键改去发布页。大小对不上，说明版本号写的是另一个包，就不用；安卓也一样 */
  mac: zip ? ({ bytes: zip, version: desk?.builds["macos-aarch64"]?.size === zip ? desk.version : undefined } as Build) : null,
  /** 两种芯片的安装包都在才算有。没有时下载页不放这颗键，全站只说命令行 */
  win: winAppArm && winAppX64 ? ({ bytes: Math.max(winAppArm, winAppX64) } as Build) : null,
  ios: (app ? { version: app.version, bytes: Number(app.fileSizeBytes) } : {}) as Build,
  android: { bytes: apk, version: droid && droid.size === apk ? droid.version : undefined } as Build,
  cli: { version: cli, bytes: Math.max(mac ?? 0, linux ?? 0) || undefined } as Build,
  wincli: (winArm && winX64 ? { version: cli, bytes: Math.max(winArm, winX64) } : {}) as Build,
};

/** 和访达里看到的一样，按 1000 进位 */
export const facts = ({ version, bytes }: Build): string[] => [version, bytes && `${Math.round(bytes / 1e6)} MB`].filter((x) => typeof x === "string");
