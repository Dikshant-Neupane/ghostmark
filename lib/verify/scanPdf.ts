import { extractFromText, type ExtractionResult } from './extractor'

export interface ScanResult extends ExtractionResult {
  pageCount: number
  locked: boolean
  layersMatched: ('visual' | 'text' | 'metadata')[]
}

// Thrown when pdfjs needs a password that was not supplied / was wrong.
export class LockedPdfError extends Error {
  constructor() {
    super('This PDF is password-protected. Enter its password to scan it.')
    this.name = 'LockedPdfError'
  }
}

// Browser-only: dynamically loads pdfjs with its bundled worker.
export async function scanPdf(data: ArrayBuffer, password?: string): Promise<ScanResult> {
  const pdfjs = await import('pdfjs-dist')
  // Bundled worker via the bundler's worker-asset handling — no CDN.
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()

  // The /Encrypt dictionary sits in the trailer: match its reference
  // pattern in the tail, not a bare substring anywhere in the file.
  const tail = new TextDecoder('latin1').decode(data.slice(-16384))
  const locked = /\/Encrypt\s+\d+\s+\d+\s+R/.test(tail)

  let pdf
  try {
    pdf = await pdfjs.getDocument({ data, ...(password ? { password } : {}) }).promise
  } catch (err) {
    if (err instanceof Error && err.name === 'PasswordException') throw new LockedPdfError()
    throw err
  }

  try {
    let fullText = ''
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum)
      const content = await page.getTextContent()
      fullText += content.items.map((item) => ('str' in item ? item.str : '')).join(' ') + '\n'
    }

    const metadata = await pdf.getMetadata().catch(() => null)
    const metaString = metadata ? JSON.stringify(metadata) : ''

    const fromText = extractFromText(fullText)
    const fromMeta = extractFromText(metaString)

    const layers = new Set<'visual' | 'text' | 'metadata'>()
    if (fromText.token) for (const l of fromText.layersMatched) layers.add(l)
    if (fromMeta.token) layers.add('metadata')

    const primary = fromText.token ? fromText : fromMeta
    return {
      ...primary,
      pageCount: pdf.numPages,
      locked,
      layersMatched: primary.token ? [...layers] : [],
    }
  } finally {
    await pdf.loadingTask.destroy()
  }
}
