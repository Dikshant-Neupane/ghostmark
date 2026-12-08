import { PDFDocument, rgb, degrees, StandardFonts } from '@cantoo/pdf-lib'

// Layer 1 — subtle tiled stamp. Non-zero opacity so it survives viewers
// and converters instead of vanishing like a fully transparent layer.
// Drawing is CropBox-aware and uses the page rotation with the correct
// sign (probe-verified: -rotation garbles pdfjs text extraction).
export async function addVisualLayer(pdfDoc: PDFDocument, text: string): Promise<void> {
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const size = 11
  const textWidth = font.widthOfTextAtSize(text, size)

  for (const page of pdfDoc.getPages()) {
    const crop = page.getCropBox()
    const rotation = page.getRotation().angle
    // Tile density follows visible page size and stamp width.
    const cols = Math.min(6, Math.max(2, Math.floor(crop.width / (textWidth + 60))))
    const rows = Math.min(8, Math.max(3, Math.floor(crop.height / 130)))
    const cellWidth = crop.width / cols
    const cellHeight = crop.height / rows

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        page.drawText(text, {
          x: crop.x + cellWidth * col + (cellWidth - textWidth) / 2,
          y: crop.y + cellHeight * row + cellHeight / 2,
          size,
          font,
          color: rgb(0.45, 0.45, 0.45),
          // Displayed angle should be -18°, so content angle = rotation - 18.
          rotate: degrees(rotation - 18),
          opacity: 0.07,
        })
      }
    }
  }
}
