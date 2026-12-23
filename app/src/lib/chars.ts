const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })
/** Its characters as people see them: a flag, or a face with the colour of its skin, is one. */
export const charsOf = (text: string) => Array.from(segmenter.segment(text), (x) => x.segment)
/** How wide it is about, a Chinese character counting for two letters. */
export const widthOf = (text: string) => [...text].reduce((n, x) => n + (x > "\u2e7f" ? 2 : 1), 0)
