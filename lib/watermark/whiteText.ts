import { PDFDocument, rgb, degrees, StandardFonts } from '@cantoo/pdf-lib'

// Layer 1 — subtle tiled stamp. Non-zero opacity so it survives viewers
// and converters instead of vanishing like a fully transparent layer.
export async function addVisualLayer(pdfDoc: PDFDocument, text: string): Promise<void> {
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const size = 11
  const textWidth = font.widthOfTextAtSize(text, size)

  for (const page of pdfDoc.getPages()) {
    const { width, height } = page.getSize()
    const rotation = page.getRotation().angle
    // Tile density follows page size and stamp width.
    const cols = Math.min(6, Math.max(2, Math.floor(width / (textWidth + 60))))
    const rows = Math.min(8, Math.max(3, Math.floor(height / 130)))
    const cellWidth = width / cols
    const cellHeight = height / rows

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        page.drawText(text, {
          x: cellWidth * col + (cellWidth - textWidth) / 2,
          y: cellHeight * row + cellHeight / 2,
          size,
          font,
          color: rgb(0.45, 0.45, 0.45),
          // Compensate page rotation so the tile stays diagonal to the reader.
          rotate: degrees(-18 - rotation),
          opacity: 0.07,
        })
      }
    }
  }
}

// Backwards-compatible alias.
export const addWhiteTextLayer = addVisualLayer
