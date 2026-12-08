import {
  PDFDocument, PDFName, PDFString, PDFNumber, PDFArray, PDFDict,
  rgb, degrees, StandardFonts,
} from '@cantoo/pdf-lib'
import { TOKEN_PATTERN, UUID_PATTERN } from '../records/token'

const ZERO = '\u200B'
const ONE = '\u200C'

// Zero-width binary encoding — used only inside the annotation, never in
// drawn text (pdf-lib's WinAnsi fonts cannot encode these code points).
export function encodeZeroWidth(value: string): string {
  return value
    .split('')
    .map((char) => {
      const binary = char.charCodeAt(0).toString(2).padStart(8, '0')
      return binary.split('').map((bit) => (bit === '0' ? ZERO : ONE)).join('')
    })
    .join('')
}

export function decodeZeroWidth(text: string): string | null {
  const hidden = text.split('').filter((c) => c === ZERO || c === ONE).join('')
  if (hidden.length < 8) return null
  const binary = hidden.split('').map((c) => (c === ZERO ? '0' : '1')).join('')
  const chars: string[] = []
  for (let i = 0; i + 8 <= binary.length; i += 8) {
    chars.push(String.fromCharCode(parseInt(binary.slice(i, i + 8), 2)))
  }
  const decoded = chars.join('')
  return TOKEN_PATTERN.test(decoded) || UUID_PATTERN.test(decoded) ? decoded : null
}

// Layer 2 — (a) plain GM_ID marker drawn on every page (pdfjs-extractable),
// (b) bonus zero-width annotation + GhostMarkID Info key on page 1.
// Marker placement is per-rotation and CropBox-aware: the displayed bottom
// edge is a side edge in unrotated space for 90°/270° pages, and the text
// angle in content space must be +rotation to read upright (probe-verified).
export async function addTextFingerprint(pdfDoc: PDFDocument, token: string): Promise<void> {
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const marker = `GM_ID:${token}`
  const size = 6
  const markerWidth = font.widthOfTextAtSize(marker, size)

  for (const page of pdfDoc.getPages()) {
    const crop = page.getCropBox()
    const rotation = ((page.getRotation().angle % 360) + 360) % 360
    let x: number, y: number
    switch (rotation) {
      case 90: // displayed bottom = unrotated right edge
        x = crop.x + crop.width - 20; y = crop.y + (crop.height - markerWidth) / 2; break
      case 180: // displayed bottom = unrotated top edge, text runs -x
        x = crop.x + (crop.width + markerWidth) / 2; y = crop.y + crop.height - 20; break
      case 270: // displayed bottom = unrotated left edge, text runs -y
        x = crop.x + 20; y = crop.y + (crop.height + markerWidth) / 2; break
      default: // 0 and non-right angles: unrotated bottom edge
        x = crop.x + Math.max(12, (crop.width - markerWidth) / 2); y = crop.y + 14; break
    }
    page.drawText(marker, {
      x, y, size, font,
      color: rgb(0.3, 0.3, 0.3),
      rotate: degrees(rotation),
      opacity: 0.5,
    })
  }

  const firstPage = pdfDoc.getPages()[0]
  if (firstPage) {
    const annotation = pdfDoc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Text'),
      Rect: [0, 0, 0, 0],
      Contents: PDFString.of(encodeZeroWidth(token)),
      F: PDFNumber.of(2),
      NM: PDFString.of(`ghostmark-${token}`),
    })
    const annotRef = pdfDoc.context.register(annotation)
    const pageDict = firstPage.node
    const annotsKey = PDFName.of('Annots')
    const existing = pageDict.lookupMaybe(annotsKey, PDFArray)
    if (existing) existing.push(annotRef)
    else pageDict.set(annotsKey, pdfDoc.context.obj([annotRef]))
  }

  const infoRef = pdfDoc.context.trailerInfo.Info
  if (infoRef) {
    const infoDict = pdfDoc.context.lookup(infoRef, PDFDict)
    if (infoDict) infoDict.set(PDFName.of('GhostMarkID'), PDFString.of(token))
  }
}
