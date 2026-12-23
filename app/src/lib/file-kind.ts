import type { FileArt, FileHue } from "@/components/FileIcon"

// RULE-035: what kind of file a name is, by its extension — the file card's icon and its hue.
// The same table, icons and hues as the App's (mobile/src/lib/file-kind.ts).

export type FileKind = { name: string; icon: FileArt; hue: FileHue }

const KINDS: [extensions: string[], kind: FileKind][] = [
  [["pdf"], { name: "pdf", icon: "file-pdf", hue: "red" }],
  [["csv", "tsv", "xls", "xlsx", "numbers", "ods"], { name: "sheet", icon: "file-sheet", hue: "green" }],
  [["ppt", "pptx", "key", "odp"], { name: "slides", icon: "file-slides", hue: "orange" }],
  [["doc", "docx", "pages", "rtf", "odt"], { name: "document", icon: "file-text", hue: "blue" }],
  [["zip", "tar", "gz", "tgz", "bz2", "xz", "7z", "rar"], { name: "archive", icon: "file-archive", hue: "yellow" }],
  [["png", "jpg", "jpeg", "gif", "webp", "avif", "heic", "heif", "svg", "bmp", "tif", "tiff"], { name: "image", icon: "file-image", hue: "cyan" }],
  [["mp3", "wav", "m4a", "aac", "flac", "ogg", "oga", "opus", "aif", "aiff"], { name: "audio", icon: "file-audio", hue: "pink" }],
  [["mp4", "mov", "webm", "mkv", "avi", "m4v"], { name: "video", icon: "file-video", hue: "purple" }],
  [
    ["json", "jsonl", "js", "jsx", "mjs", "cjs", "ts", "tsx", "py", "rb", "go", "rs", "java", "kt", "swift", "c", "h", "cpp", "cs", "php", "sh", "sql", "html", "htm", "css", "scss", "xml", "yml", "yaml", "toml"],
    { name: "code", icon: "file-code", hue: "cyan" },
  ],
  [["txt", "md", "markdown", "log", "ini"], { name: "text", icon: "file-text", hue: "blue" }],
]

/** The kind of a file by its name's extension; none for one not in the table, which shows the plain file icon. */
export function kindOf(name: string): FileKind | undefined {
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : ""
  return KINDS.find(([extensions]) => extensions.includes(ext))?.[1]
}
