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
export async function addTextFingerprint(pdfDoc: PDFDocument, token: string): Promise<void> {
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const marker = `GM_ID:${token}`
  const size = 6
  const markerWidth = font.widthOfTextAtSize(marker, size)

  for (const page of pdfDoc.getPages()) {
    const { width } = page.getSize()
    const rotation = page.getRotation().angle
    page.drawText(marker, {
      x: Math.max(12, (width - markerWidth) / 2),
      y: 14,
      size,
      font,
      color: rgb(0.3, 0.3, 0.3),
      rotate: degrees(-rotation),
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

export const addUnicodeFingerprint = addTextFingerprint
export const decodeFingerprint = decodeZeroWidth
