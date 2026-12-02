/**
 * A picture ready to upload as an avatar (API-045): turned upright, long side at most 2048 px, as JPEG. A phone photo
 * can be past the server's 5 MB or its decoding limit; the server crops and scales it to 512 px anyway. Transparent
 * parts go white, as the server would make them. Throws when the browser can't read the file as an image.
 */
export async function shrinkPicture(file: Blob, longSide = 2048): Promise<Blob> {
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
