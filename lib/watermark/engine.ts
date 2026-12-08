import { PDFDocument } from '@cantoo/pdf-lib'
import { addVisualLayer } from './whiteText'
import { addTextFingerprint } from './unicodeFingerprint'
import { addMetadataLayer } from './metadata'
import { generateToken } from '../records/token'
import type { LayerName } from '../records/schema'

export interface WatermarkConfig {
  text: string
  layers?: { visual: boolean; text: boolean; metadata: boolean }
  // Optional lock. Passwords never leave the browser / are never stored.
  lock?: LockOptions
}

export interface LockOptions {
  mode: 'edit' | 'open'
  // 'open' mode: password recipients need just to view (min 12 chars).
  openPassword?: string
  // Password holding edit rights (min 8 chars, must differ from open).
  ownerPassword: string
  allowPrint?: boolean
}

export interface WatermarkResult {
  pdfBytes: Uint8Array
  token: string
  watermarkId: string // legacy alias of token
  layersApplied: LayerName[]
  locked: boolean
  lockMode: 'edit' | 'open' | null
}

// The visual stamp uses a WinAnsi standard font: characters outside
// WinAnsi would render as garbage, so reject them with a clear error.
const WINANSI_SAFE = /^[\x20-\x7E\u00A0-\u00FF\u20AC\u2018\u2019\u201C\u201D\u2013\u2014\u2026\u2022]*$/

export function validateStampText(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Watermark text is required.')
  if (trimmed.length > 60) throw new Error('Watermark text must be 60 characters or fewer.')
  if (!WINANSI_SAFE.test(trimmed)) {
    throw new Error('Watermark text contains characters the stamp font cannot draw (Latin letters, numbers and common punctuation only).')
  }
  return trimmed
}

export async function applyWatermark(
  fileBuffer: ArrayBuffer,
  config: WatermarkConfig,
): Promise<WatermarkResult> {
  const layers = config.layers ?? { visual: true, text: true, metadata: true }
  if (!layers.visual && !layers.text && !layers.metadata) {
    // A token embedded nowhere would be untraceable — refuse, don't fake it.
    throw new Error('Select at least one protection layer.')
  }
  const stampText = layers.visual ? validateStampText(config.text) : config.text

  let pdfDoc: PDFDocument
  try {
    pdfDoc = await PDFDocument.load(fileBuffer)
  } catch {
    throw new Error(
      'Could not read this PDF. It may be encrypted, password-protected, or corrupted.',
    )
  }
  if (pdfDoc.getPageCount() === 0) {
    throw new Error('This PDF has no pages.')
  }

  const token = generateToken()
  const layersApplied: LayerName[] = []

  if (layers.visual) {
    await addVisualLayer(pdfDoc, stampText)
    layersApplied.push('visual')
  }
  if (layers.text) {
    await addTextFingerprint(pdfDoc, token)
    layersApplied.push('text')
  }
  if (layers.metadata) {
    await addMetadataLayer(pdfDoc, token)
    layersApplied.push('metadata')
  }

  // Optional lock, applied LAST, after every watermark layer.
  // AES-256 (security handler R6) via @cantoo/pdf-lib's encrypt().
  const lock = config.lock
  let locked = false
  if (lock) {
    if (lock.ownerPassword.length < 8) {
      throw new Error('Owner password must be at least 8 characters.')
    }
    let userPassword = ''
    if (lock.mode === 'open') {
      if (!lock.openPassword || lock.openPassword.length < 12) {
        throw new Error('Open password must be at least 12 characters.')
      }
      if (lock.openPassword === lock.ownerPassword) {
        throw new Error('Open and owner passwords must be different.')
      }
      userPassword = lock.openPassword
    }
    pdfDoc.encrypt({
      userPassword,
      ownerPassword: lock.ownerPassword,
      permissions: {
        // Print denied by default: print-to-PDF makes a clean copy that
        // loses the text and metadata layers.
        printing: lock.allowPrint ? 'highResolution' : false,
        modifying: false,
        copying: false,
        annotating: false,
        fillingForms: false,
        contentAccessibility: true,
        documentAssembly: false,
      },
    })
    locked = true
  }

  const pdfBytes = await pdfDoc.save()
  return { pdfBytes, token, watermarkId: token, layersApplied, locked, lockMode: locked && lock ? lock.mode : null }
}
