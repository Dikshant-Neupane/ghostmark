import { PDFDocument } from '@cantoo/pdf-lib'
import { addVisualLayer } from './whiteText'
import { addTextFingerprint } from './unicodeFingerprint'
import { addMetadataLayer } from './metadata'
import { generateToken } from '../records/token'
import type { LayerName } from '../records/schema'

export interface WatermarkConfig {
  text: string
  recipientName: string
  recipientEmail: string
  layers?: { visual: boolean; text: boolean; metadata: boolean }
  // Optional lock. Passwords never leave the browser / are never stored.
  lock?: LockOptions
  /** @deprecated Use lock — maps to edit mode. */
  ownerPassword?: string
  allowPrint?: boolean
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

export async function applyWatermark(
  fileBuffer: ArrayBuffer,
  config: WatermarkConfig,
): Promise<WatermarkResult> {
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

  const layers = config.layers ?? { visual: true, text: true, metadata: true }
  const token = generateToken()
  const layersApplied: LayerName[] = []

  if (layers.visual) {
    await addVisualLayer(pdfDoc, config.text)
    layersApplied.push('visual')
  }
  if (layers.text) {
    await addTextFingerprint(pdfDoc, token)
    layersApplied.push('text')
  }
  if (layers.metadata) {
    await addMetadataLayer(pdfDoc, config, token)
    layersApplied.push('metadata')
  }

  // Optional lock, applied LAST, after every watermark layer.
  // AES-256 (security handler R6) via @cantoo/pdf-lib's encrypt().
  const lock: LockOptions | undefined =
    config.lock ??
    (config.ownerPassword
      ? { mode: 'edit', ownerPassword: config.ownerPassword, allowPrint: config.allowPrint }
      : undefined)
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
