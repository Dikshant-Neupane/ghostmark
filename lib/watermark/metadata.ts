import { PDFDocument } from '@cantoo/pdf-lib'

// Layer 3 — metadata mark. Token only: PDF properties are readable by
// anyone, so no recipient name/email is written here.
export async function addMetadataLayer(pdfDoc: PDFDocument, token: string): Promise<void> {
  pdfDoc.setAuthor('GhostMark')
  pdfDoc.setSubject(`Watermarked — ID: ${token}`)
  pdfDoc.setKeywords(['ghostmark', `id:${token}`])
  pdfDoc.setCreator('GhostMark')
  pdfDoc.setProducer('GhostMark')
}
