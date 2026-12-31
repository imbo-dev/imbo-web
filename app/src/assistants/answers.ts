import type { Message } from "@/data/contract"

/** I am one, on a page or out of a terminal. */
const by = (m: Message) => (m.from_me ? undefined : m.from.agent?.id)
const to = (m: Message) => (m.to?.tool === "terminal" ? undefined : m.to?.id)

/**
 * In a talk with an assistant, that it is plain what this one answers, though it names it, as it does each time: that isn't
 * written over it then. It is, when whoever said that said more to the same one since, or whoever answers answered something
 * else between; when that isn't here, is gone, or is a part picked out of it; and when it is I who answer. `all`: in the
 * order they came.
 */
export function plainlyAnswers(m: Message, all: Message[]) {
  const { quote: q } = m, i = q ? all.findIndex((x) => x.id === q.id) : -1
  if (!q || i < 0 || m.from_me || q.text !== undefined || q.from_name === undefined) return false
  const asked = all[i], between = all.slice(i + 1, all.indexOf(m))
  return !between.some((x) => (by(x) === by(asked) && to(x) === to(asked)) || (by(x) === by(m) && x.quote && x.quote.id !== q.id))
}
