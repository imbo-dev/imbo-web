const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })
/** Its characters as people see them: a flag, or a face with the colour of its skin, is one. */
export const charsOf = (text: string) => Array.from(segmenter.segment(text), (x) => x.segment)
