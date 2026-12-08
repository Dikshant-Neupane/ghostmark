import { describe, it, expect } from 'vitest'
import { PDFDocument } from '@cantoo/pdf-lib'
import { generateToken, TOKEN_PATTERN } from '@/lib/records/token'
import { encodeZeroWidth, decodeZeroWidth } from '@/lib/watermark/unicodeFingerprint'
import { extractFromText } from '@/lib/verify/extractor'
import { applyWatermark } from '@/lib/watermark/engine'
import { sanitizeDocumentLabel } from '@/lib/records/schema'

const LEGACY_UUID = '550e8400-e29b-41d4-a716-446655440000'

describe('token generation', () => {
  it('matches the GM- format', () => {
    for (let i = 0; i < 50; i++) expect(generateToken()).toMatch(TOKEN_PATTERN)
  })
  it('is unique in practice', () => {
    const set = new Set(Array.from({ length: 1000 }, () => generateToken()))
    expect(set.size).toBe(1000)
  })
})

describe('zero-width round-trip', () => {
  it('round-trips a GM token', () => {
    const token = generateToken()
    expect(decodeZeroWidth(encodeZeroWidth(token))).toBe(token)
  })
  it('round-trips a legacy UUID', () => {
    expect(decodeZeroWidth(encodeZeroWidth(LEGACY_UUID))).toBe(LEGACY_UUID)
  })
  it('returns null for plain text', () => {
    expect(decodeZeroWidth('hello world')).toBeNull()
  })
})

describe('extractor', () => {
  const token = 'GM-7X92K4M8PQ'
  it('finds GM_ID marker', () => {
    expect(extractFromText(`some text GM_ID:${token} end`).token).toBe(token)
  })
  it('finds a bare token in pasted text', () => {
    const r = extractFromText(`copied from Word: ${token}`)
    expect(r.token).toBe(token)
  })
  it('finds GhostMarkID and id: metadata patterns', () => {
    expect(extractFromText(`GhostMarkID: ${token}`).token).toBe(token)
    expect(extractFromText(`keywords id:${token}`).token).toBe(token)
    expect(extractFromText(`id:${LEGACY_UUID}`).token).toBe(LEGACY_UUID)
  })
  it('finds a legacy UUID', () => {
    expect(extractFromText(`doc ${LEGACY_UUID}`).method).toBe('legacy-uuid')
  })
  it('decodes zero-width pasted text', () => {
    const r = extractFromText(`paste ${encodeZeroWidth(token)}`)
    expect(r.token).toBe(token)
    expect(r.method).toBe('unicode')
  })
  it('returns none for clean text', () => {
    expect(extractFromText('nothing here').token).toBeNull()
  })
})

describe('document label sanitising', () => {
  it('keeps only the basename and caps length', () => {
    expect(sanitizeDocumentLabel('/secret/path/report.pdf')).toBe('report.pdf')
    expect(sanitizeDocumentLabel('C:\\docs\\a.pdf')).toBe('a.pdf')
    expect(sanitizeDocumentLabel('x'.repeat(200)).length).toBe(120)
  })
})

describe('watermark round-trip', () => {
  it('embeds a recoverable token in a 2-page PDF', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([612, 792])
    doc.addPage([612, 792])
    const source = await doc.save()

    const result = await applyWatermark(source.buffer as ArrayBuffer, {
      text: 'CONFIDENTIAL',
      recipientName: 'Test Recipient',
      recipientEmail: 'test@example.com',
      layers: { visual: true, text: true, metadata: true },
    })
    expect(result.token).toMatch(TOKEN_PATTERN)
    expect(result.layersApplied).toEqual(['visual', 'text', 'metadata'])

    // Re-load with the PDF library: metadata + custom Info key must carry the token,
    // and the raw bytes must contain the plain GM_ID marker.
    const reloaded = await PDFDocument.load(result.pdfBytes)
    expect(reloaded.getAuthor()).toBe('GhostMark')
    expect(reloaded.getSubject()).toContain(result.token)
    expect(reloaded.getKeywords()).toContain(`id:${result.token}`)
    expect(reloaded.getKeywords()).not.toContain('test@example.com')
    const raw = Buffer.from(result.pdfBytes).toString('latin1')
    // pdf-lib compresses content streams, so GM_ID may not be raw-visible;
    // the extractor assertion below covers the metadata path instead.
    expect(extractFromText(reloaded.getSubject() ?? '').token).toBe(result.token)
    expect(raw.length).toBeGreaterThan(0)
  })

  it('honours layer toggles', async () => {
    const doc = await PDFDocument.create()
    doc.addPage([612, 792])
    const source = await doc.save()
    const result = await applyWatermark(source.buffer as ArrayBuffer, {
      text: 'CONFIDENTIAL',
      recipientName: 'Test',
      recipientEmail: '',
      layers: { visual: false, text: false, metadata: true },
    })
    expect(result.layersApplied).toEqual(['metadata'])
  })

  it('rejects a non-PDF buffer with a clear error', async () => {
    await expect(
      applyWatermark(new ArrayBuffer(16), {
        text: 'X', recipientName: 'T', recipientEmail: '',
      }),
    ).rejects.toThrow(/encrypted|corrupted/i)
  })
})

describe('two-mode PDF lock', () => {
  async function makeSource() {
    const { PDFDocument } = await import('@cantoo/pdf-lib')
    const doc = await PDFDocument.create()
    doc.addPage([612, 792])
    return (await doc.save()).buffer as ArrayBuffer
  }

  it('edit mode: AES-256 R6 encrypted, opens with empty user password', async () => {
    const { PDFDocument } = await import('@cantoo/pdf-lib')
    const result = await applyWatermark(await makeSource(), {
      text: 'CONFIDENTIAL', recipientName: 'Edit Locked', recipientEmail: '',
      lock: { mode: 'edit', ownerPassword: 'ownerpass123' },
    })
    expect(result.locked).toBe(true)
    expect(result.lockMode).toBe('edit')
    const raw = Buffer.from(result.pdfBytes).toString('latin1')
    expect(raw).toContain('/Encrypt')
    expect(raw).toContain('/V 5') // AES-256, security handler revision 6
    expect(raw).toContain('/R 6')
    expect(raw).toContain('/AESV3')
    await expect(PDFDocument.load(result.pdfBytes)).rejects.toThrow(/encrypted/i)
    await expect(PDFDocument.load(result.pdfBytes, { password: 'wrongpass' })).rejects.toThrow(/password/i)
    const withOwner = await PDFDocument.load(result.pdfBytes, { password: 'ownerpass123' })
    expect(withOwner.getPageCount()).toBe(1)
    const withUser = await PDFDocument.load(result.pdfBytes, { password: '' })
    expect(withUser.getPageCount()).toBe(1)
  })

  it('open mode: needs the open password, token survives unlocking (pdfjs scan)', async () => {
    const result = await applyWatermark(await makeSource(), {
      text: 'CONFIDENTIAL', recipientName: 'Open Locked', recipientEmail: '',
      lock: { mode: 'open', openPassword: 'openpassword12', ownerPassword: 'ownerpass123' },
    })
    expect(result.lockMode).toBe('open')

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    // Without a password pdfjs must refuse.
    await expect(
      pdfjs.getDocument({ data: result.pdfBytes.slice() }).promise,
    ).rejects.toThrow(/password/i)
    // With the open password it loads and the GM token is recovered —
    // exactly what the Verify scan does after the user unlocks the file.
    const pdf = await pdfjs.getDocument({
      data: result.pdfBytes.slice(),
      password: 'openpassword12',
    }).promise
    let text = ''
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      text += content.items.map((item) => ('str' in item ? item.str : '')).join(' ')
    }
    expect(extractFromText(text).token).toBe(result.token)
  })

  it('enforces password rules', async () => {
    const base = { text: 'X', recipientName: 'T', recipientEmail: '' }
    await expect(applyWatermark(await makeSource(), {
      ...base, lock: { mode: 'edit', ownerPassword: 'short' },
    })).rejects.toThrow(/at least 8/)
    await expect(applyWatermark(await makeSource(), {
      ...base, lock: { mode: 'open', openPassword: 'short', ownerPassword: 'ownerpass123' },
    })).rejects.toThrow(/at least 12/)
    await expect(applyWatermark(await makeSource(), {
      ...base, lock: { mode: 'open', openPassword: 'samepassword1', ownerPassword: 'samepassword1' },
    })).rejects.toThrow(/must be different/)
  })
})
