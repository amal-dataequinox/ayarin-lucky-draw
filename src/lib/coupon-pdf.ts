import { PDFDocument } from "pdf-lib";
/** Lossless coupon artwork on one aspect-ratio-matched page, at 144 pixels/inch. */
export async function couponPDF(png: Uint8Array, number: string) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Coupon ${number}`);
  doc.setCreator("Ayarin Lucky Draw");
  const image = await doc.embedPng(png);
  const page = doc.addPage([image.width / 2, image.height / 2]);
  page.drawImage(image, {
    x: 0,
    y: 0,
    width: page.getWidth(),
    height: page.getHeight(),
  });
  return doc.save();
}
