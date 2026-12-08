import { PDFDocument } from '@cantoo/pdf-lib'

export interface MetadataConfig {
  text: string
  recipientName: string
  recipientEmail: string
}

// Layer 3 — metadata mark. No recipient name/email here: PDF properties
// are readable by anyone, so they must not leak PII.
export async function addMetadataLayer(
  pdfDoc: PDFDocument,
  _config: MetadataConfig,
  token: string,
): Promise<void> {
  pdfDoc.setAuthor('GhostMark')
  pdfDoc.setSubject(`Watermarked — ID: ${token}`)
  pdfDoc.setKeywords(['ghostmark', `id:${token}`])
  pdfDoc.setCreator('GhostMark')
  pdfDoc.setProducer('GhostMark v2.0.0')
}
