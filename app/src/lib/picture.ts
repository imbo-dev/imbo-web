import { CLOSEST, type Look } from "./frame"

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

/** What a picture is by its first bytes, whatever its name says; nothing for what can't be an avatar (RULE-AVATAR-001). */
async function kindOf(file: Blob) {
  const d = new Uint8Array(await file.slice(0, 32).arrayBuffer()), tag = (at: number) => String.fromCharCode(...d.subarray(at, at + 4))
  if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return "jpeg"
  if (d[0] === 0x89 && tag(1) === "PNG\r") return "png"
  if (tag(0) === "GIF8") return "gif"
  if (tag(0) === "RIFF" && tag(8) === "WEBP") return "webp"
  if (tag(4) === "ftyp" && /^(hei|hev|mif|msf)/.test(tag(8))) return "heic"
}
/** Whether a PNG goes on to its end: Safari and Firefox take one that breaks off, and leave the rest of it empty. */
async function goesOn(png: Blob) {
  const d = new DataView(await png.arrayBuffer())
  for (let at = 8; at + 12 <= d.byteLength; at += 12 + d.getUint32(at)) if (d.getUint32(at + 4) === 0x49454e44) return true
  return false
}
/** A red square of 8 by 8, as an iPhone would write it. */
const HEIC = "AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAABhm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAOZpcHJwAAAAxWlwY28AAAATY29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAACAAAAAgAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAAcWh2Y0MBA3AAAACwAAAAAAAe8AD8/fj4AAALA6AAAQAXQAEMAf//A3AAAAMAsAAAAwAAAwAecCShAAEAI0IBAQNwAAADALAAAAMAAAMAHqAUIEHAmw7iHuRZVNwICBgCogABAAlEAcBgwLIRFNkAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAAboAAAArAAAAAW1kYXQAAAAAAAAAOwAAACcoAa+iyvwFmn9s2/kBg9MUSJeI2kxdhYylxOxyc+J26mEFtWmxZsA="
let heic: Promise<boolean> | undefined
/** Whether this browser opens the photos of an iPhone: Safari does, the others don't. */
export const opensHeic = () =>
  (heic ??= createImageBitmap(new Blob([Uint8Array.from(atob(HEIC), (c) => c.charCodeAt(0))], { type: "image/heic" })).then(
    (b) => (b.close(), true),
    () => false,
  ))

/** The most an avatar is sent with, a side. */
const AVATAR_PX = 1024
/** What is shown while it is adjusted: a canvas over 16 million pixels is one Safari on an iPhone won't draw on. */
const SHOWN_PX = 12_000_000
/**
 * A picture picked for an avatar. `bitmap`: what the avatar is cut from, upright, and never smaller than what the closest
 * look at it needs. `url`: the same to look at. `close` gives both back.
 */
export type Opened = { width: number; height: number; url: string; bitmap: ImageBitmap; close: () => void }
/** Opens it, a moving one at its first picture. Throws when it is no picture, when it is broken or when it is too big to open. */
export async function openPicture(file: Blob): Promise<Opened> {
  const kind = await kindOf(file)
  if (!kind || pictureTooBig((await sizeOfPicture(file)) ?? {}) || (kind === "png" && !(await goesOn(file)))) throw new Error("It can't be used as a picture.")
  const whole = await createImageBitmap(file, { imageOrientation: "from-image" }), { width: w, height: h } = whole
  const small = (k: number) => ({ resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: "high" as const })
  const near = (AVATAR_PX * CLOSEST) / Math.min(w, h), bitmap = near < 1 ? await createImageBitmap(whole, small(near)) : whole
  if (bitmap !== whole) whole.close()
  const { width, height } = bitmap, k = Math.min(1, Math.sqrt(SHOWN_PX / (width * height)))
  const url = URL.createObjectURL(await jpeg(drawn(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)), (c) => c.scale(k, k), bitmap), 0.92))
  const img = new Image()
  img.src = url
  await img.decode()
  return { width, height, url, bitmap, close: () => (bitmap.close(), URL.revokeObjectURL(url)) }
}
/** What stands in the frame, as a square JPEG: no larger than it is in the picture, without anything the camera wrote. */
export async function cutPicture({ width: w, height: h, bitmap }: Opened, { z, x, y, turns }: Look): Promise<Blob> {
  const side = Math.max(1, Math.round(Math.min(w, h) / z)), out = Math.min(AVATAR_PX, side)
  // Halved once on its way: a browser that only looks at the four nearest pixels would leave the others out.
  const n = side >= out * 2 ? out * 2 : out, k = (n * z) / Math.min(w, h)
  const cut = drawn(n, n, (c) => (c.translate(n / 2 + x * n, n / 2 + y * n), c.rotate((-turns * Math.PI) / 2), c.scale(k, k), c.translate(-w / 2, -h / 2)), bitmap)
  return jpeg(n === out ? cut : drawn(out, out, (c) => c.scale(0.5, 0.5), cut), 0.9)
}
/** A canvas of that size with the picture on white, laid by `lay`. */
function drawn(width: number, height: number, lay: (c: CanvasRenderingContext2D) => void, picture: CanvasImageSource) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height }), c = canvas.getContext("2d")!
  c.fillStyle = "white"
  c.fillRect(0, 0, width, height)
  c.imageSmoothingQuality = "high"
  lay(c)
  c.drawImage(picture, 0, 0)
  return canvas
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
