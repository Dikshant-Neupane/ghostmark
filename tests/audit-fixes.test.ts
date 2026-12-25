import { describe, it, expect, vi, beforeAll } from 'vitest'
import { PDFDocument, degrees } from '@cantoo/pdf-lib'
import { applyWatermark } from '@/lib/watermark/engine'
import { extractFromText } from '@/lib/verify/extractor'
import { encodeZeroWidth } from '@/lib/watermark/unicodeFingerprint'

// --- In-memory @vercel/kv mock. get() mimics Upstash auto-deserialisation:
// a JSON-looking string comes back as an object, not a string (F-04). ---
const kvData = new Map<string, string>()
const kvTtls = new Map<string, number>()
const mockKv = {
  async get(key: string) {
    const raw = kvData.get(key)
    if (raw === undefined) return null
    try { const v = JSON.parse(raw); return typeof v === 'object' && v !== null ? v : raw } catch { return raw }
  },
  async set(key: string, value: string, opts?: { nx?: boolean }) {
    if (opts?.nx && kvData.has(key)) return null
    kvData.set(key, value)
    return 'OK'
  },
  async incr(key: string) {
    const next = (parseInt(kvData.get(key) ?? '0', 10) || 0) + 1
    kvData.set(key, String(next))
    return next
  },
  async expire(key: string, seconds: number) { kvTtls.set(key, seconds); return 1 },
  async ttl(key: string) { return kvTtls.get(key) ?? -1 },
  async exists(key: string) { return kvData.has(key) ? 1 : 0 },
}
vi.mock('@vercel/kv', () => ({ kv: mockKv }))

async function src(setup?: (doc: PDFDocument) => void) {
  const doc = await PDFDocument.create()
  doc.addPage([612, 792])
  setup?.(doc)
  return (await doc.save()).buffer as ArrayBuffer
}

async function pdfjsText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise
  let text = ''
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent()
    text += content.items.map((item) => ('str' in item ? item.str : '')).join(' ') + '\n'
  }
  await pdf.loadingTask.destroy()
  return text
}

describe('engine guards (F-01, F-13)', () => {
  it('refuses when every layer is off', async () => {
    await expect(
      applyWatermark(await src(), { text: 'X', layers: { visual: false, text: false, metadata: false } }),
    ).rejects.toThrow(/at least one protection layer/)
  })
  it('rejects stamp text the WinAnsi font cannot draw', async () => {
    await expect(applyWatermark(await src(), { text: 'गोपनीय' })).rejects.toThrow(/cannot draw/)
  })
  it('rejects stamp text over 60 characters', async () => {
    await expect(applyWatermark(await src(), { text: 'A'.repeat(61) })).rejects.toThrow(/60 characters/)
  })
})

describe('rotated and cropped pages (F-02, F-03)', () => {
  it.each([90, 180, 270])('token + stamp survive a %i° page', async (angle) => {
    const result = await applyWatermark(
      await src((doc) => doc.getPages()[0].setRotation(degrees(angle))),
      { text: 'CONFIDENTIAL' },
    )
    const text = await pdfjsText(result.pdfBytes)
    expect(extractFromText(text).token).toBe(result.token)
    expect(text).toContain('CONFIDENTIAL')
  })
  it('token survives a CropBox-offset page', async () => {
    const result = await applyWatermark(
      await src((doc) => doc.getPages()[0].setCropBox(200, 200, 300, 400)),
      { text: 'CONFIDENTIAL' },
    )
    const text = await pdfjsText(result.pdfBytes)
    expect(extractFromText(text).token).toBe(result.token)
  })
})

describe('extractor boundaries (F-12)', () => {
  it('does not truncate an over-long GM- string into a token', () => {
    expect(extractFromText('leak GM-7X92K4M8PQZ end').token).toBeNull()
  })
  it('does not match a token glued to a preceding word character', () => {
    expect(extractFromText('xxGM-7X92K4M8PQ').token).toBeNull()
  })
  it('unicode hits report the text layer', () => {
    const r = extractFromText(`paste ${encodeZeroWidth('GM-7X92K4M8PQ')}`)
    expect(r.token).toBe('GM-7X92K4M8PQ')
    expect(r.layersMatched).toEqual(['text'])
  })
})

describe('permission flags pinned (audit FP check)', () => {
  it('edit lock: only content-accessibility is granted; allowPrint adds print', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const locked = await applyWatermark(await src(), {
      text: 'X', lock: { mode: 'edit', ownerPassword: 'ownerpass123' },
    })
    const pdf1 = await pdfjs.getDocument({ data: locked.pdfBytes.slice() }).promise
    expect(await pdf1.getPermissions()).toEqual(new Set([512]))
    await pdf1.loadingTask.destroy()
    const printable = await applyWatermark(await src(), {
      text: 'X', lock: { mode: 'edit', ownerPassword: 'ownerpass123', allowPrint: true },
    })
    const pdf2 = await pdfjs.getDocument({ data: printable.pdfBytes.slice() }).promise
    expect(await pdf2.getPermissions()).toContain(4)
    await pdf2.loadingTask.destroy()
  })
})

describe('KV store with mocked @vercel/kv (F-04, F-10)', () => {
  beforeAll(() => {
    process.env.KV_REST_API_URL = 'https://mock.kv.local'
    process.env.KV_REST_API_TOKEN = 'mock-token'
  })
  const record = {
    token: 'GM-7X92K4M8PQ', recipientName: 'Ada', recipientEmail: 'ada@example.com',
    documentLabel: 'report.pdf', createdAt: new Date().toISOString(),
    layersApplied: ['visual', 'text', 'metadata'] as const, version: 1 as const,
  }

  it('saves, reads back, and treats an identical re-save as success', async () => {
    const { saveRecord, getRecord } = await import('@/lib/records/store')
    expect(await saveRecord({ ...record, layersApplied: [...record.layersApplied] })).toEqual({ ok: true })
    // get() returns an object here (auto-deserialised) — the old code crashed on this path.
    expect(await saveRecord({ ...record, layersApplied: [...record.layersApplied] })).toEqual({ ok: true })
    const got = await getRecord(record.token)
    expect(got?.recipientName).toBe('Ada')
  })
  it('reports a collision instead of overwriting a different record', async () => {
    const { saveRecord, getRecord } = await import('@/lib/records/store')
    const res = await saveRecord({ ...record, recipientName: 'Mallory', layersApplied: [...record.layersApplied] })
    expect(res).toEqual({ ok: false, reason: 'collision' })
    expect((await getRecord(record.token))?.recipientName).toBe('Ada')
  })
  it('returns null for a corrupt stored value instead of throwing', async () => {
    const { getRecord } = await import('@/lib/records/store')
    kvData.set('wm:GM-CORRUPT000', '{not json')
    expect(await getRecord('GM-CORRUPT000')).toBeNull()
  })
  it('rate limit trips after 30 and is per-route', async () => {
    const { rateLimited } = await import('@/lib/records/store')
    const req = () => new Request('https://x.local', { headers: { 'x-vercel-forwarded-for': '203.0.113.7' } })
    let limited = false
    for (let i = 0; i < 31; i++) limited = await rateLimited(req(), 'verify')
    expect(limited).toBe(true)
    expect(await rateLimited(req(), 'records')).toBe(false)
  })
})
