import { FileIcon } from "@/components/FileIcon"
import type { FileRef } from "@/data/contract"
import { kindOf } from "@/lib/file-kind"

/** A file by what kind its name says it is. Away from bits.tsx, as the pictures of all kinds come with it. */
export function FileArt({ name }: Pick<FileRef, "name">) {
  const kind = kindOf(name)
  return <FileIcon art={kind?.icon ?? "file"} hue={kind?.hue} className="file" />
}
