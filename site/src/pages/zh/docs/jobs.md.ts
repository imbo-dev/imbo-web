import * as md from "../../../docs/jobs.zh.md";
import { docs } from "../../../copy/docs";
import { text } from "../../../lib/doc";

/** 给 agent 读的纯文本版，和网页是同一份内容 */
export const GET = () => text(md, docs.zh.web);
