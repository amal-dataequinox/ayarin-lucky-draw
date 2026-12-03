import sharp from "sharp";
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export async function normalizeLogo(input: Uint8Array) {
  if (!input.length || input.length > MAX_LOGO_BYTES)
    throw Error("Choose a logo smaller than 2 MB");
  const image = sharp(input, { limitInputPixels: 16000000, animated: false });
  const info = await image.metadata();
  if (
    !["png", "jpeg", "webp"].includes(info.format || "") ||
    (info.pages || 1) > 1
  )
    throw Error("Use a static PNG, JPEG or WebP logo");
  const png = await image
    .rotate()
    .resize({
      width: 512,
      height: 256,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
  if (png.length > 524288)
    throw Error("Logo is too detailed. Upload a simpler image");
  return png;
}
export async function readLogoUpload(req: Request) {
  if (Number(req.headers.get("content-length")) > MAX_LOGO_BYTES)
    throw Error("Choose a logo smaller than 2 MB");
  const reader = req.body?.getReader();
  if (!reader) throw Error("Choose an image to upload");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_LOGO_BYTES) {
        await reader.cancel();
        throw Error("Choose a logo smaller than 2 MB");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
