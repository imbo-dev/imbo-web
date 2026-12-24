/** Open, a picture takes four bytes a pixel; past this much the browser is left without memory, so it isn't drawn (desktop: crates/app/src/look/photo.rs). */
const HEAVY_BYTES = 1 << 30
/** Whether what it says it is would be too much to open: that is read from its head, so a lie about it is caught before the browser decodes it. */
export const pictureTooBig = (f: { width?: number; height?: number }) => (f.width ?? 0) * (f.height ?? 0) * 4 > HEAVY_BYTES

/** So far into a JPEG its size is looked for: what the camera wrote, and a small one of itself, come first. */
const HEAD_BYTES = 1 << 20
/** How large a PNG, JPEG, GIF or WebP says it is, without opening it; nothing when it says it in no way known here. */
export async function sizeOfPicture(file: Blob): Promise<{ width: number; height: number } | undefined> {
  const d = new DataView(await file.slice(0, HEAD_BYTES).arrayBuffer()), tag = (at: number) => String.fromCharCode(...new Uint8Array(d.buffer, at, 4))
  const size = (width: number, height: number) => ({ width, height })
  try {
    if (d.getUint32(0) === 0x89504e47) return size(d.getUint32(16), d.getUint32(20))
    if (tag(0) === "GIF8") return size(d.getUint16(6, true), d.getUint16(8, true))
    if (tag(0) === "RIFF" && tag(8) === "WEBP") {
      if (tag(12) === "VP8X") return size((d.getUint32(24, true) & 0xffffff) + 1, (d.getUint32(26, true) >>> 8) + 1)
      if (tag(12) === "VP8 ") return size(d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff)
      return size((d.getUint32(21, true) & 0x3fff) + 1, ((d.getUint32(21, true) >>> 14) & 0x3fff) + 1)
    }
    if (d.getUint16(0) !== 0xffd8) return undefined
    // One part after another, each with its length, up to the one that starts the picture.
    for (let at = 2; d.getUint8(at) === 0xff; at += 2 + d.getUint16(at + 2)) {
      const kind = d.getUint8(at + 1)
      if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return size(d.getUint16(at + 7), d.getUint16(at + 5))
    }
  } catch {
    // It ends before it says so.
  }
}

/**
 * A picture ready to upload as an avatar (API-045): turned upright, long side at most 2048 px, as JPEG. A phone photo
 * can be past the server's 5 MB or its decoding limit; the server crops and scales it to 512 px anyway. Transparent
 * parts go white, as the server would make them. Throws when the browser can't read the file as an image.
 */
export async function shrinkPicture(file: Blob, longSide = 2048): Promise<Blob> {
  if (pictureTooBig((await sizeOfPicture(file)) ?? {})) throw new Error("There isn't enough memory to open the picture.")
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "white"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return jpeg(canvas, 0.9)
}

const jpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The picture couldn't be encoded."))), "image/jpeg", quality),
  )

/**
 * A video's cover (ADR-077, API-094): a frame from its first second, long side at most 720 px, as a JPEG of at most
 * 512 KB. Throws when the browser can't play the file, or hasn't reached the frame within 10 s.
 */
export async function videoCover(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file)
  const video = document.createElement("video")
  video.muted = true
  video.preload = "auto"
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The video took too long to open.")), 10_000)
      video.onerror = () => (clearTimeout(timer), reject(new Error("The browser can't play the video.")))
      // A recording can have no length until it is read through: then a moment in.
      video.onloadedmetadata = () => (video.currentTime = Number.isFinite(video.duration) ? Math.min(1, video.duration / 2) : 0.1)
      video.onseeked = () => (clearTimeout(timer), resolve())
      video.src = url
    })
    const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.8, 0.6, 0.4]) {
      const cover = await jpeg(canvas, quality)
      if (cover.size <= 512 * 1024) return cover
    }
    throw new Error("The cover is over 512 KB.")
  } finally {
    video.removeAttribute("src")
    video.load()
    URL.revokeObjectURL(url)
  }
}
