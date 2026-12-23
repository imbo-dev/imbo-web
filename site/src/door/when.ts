/** 这一块什么时候露。空格隔开的都要满足，竖线隔开的满足一个就行；词由 main.ts 按眼下的情形给。
    脚本来之前页面是「正在读」的样子，别的先藏着 */
export const when = (rule: string): { "data-when": string; hidden: boolean } => ({ "data-when": rule, hidden: !rule.split(" ").every((r) => r.split("|").includes("loading")) });
