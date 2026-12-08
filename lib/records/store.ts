import { kv } from '@vercel/kv'
import { sha256 } from '@/lib/utils/hash'
import type { WatermarkRecord } from './schema'

export const RECORD_TTL_SECONDS = 7776000 // 90 days

export function kvConfigured(): boolean {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
}

// @vercel/kv auto-deserialises JSON-looking values, so a stored record can
// come back as a string OR an object. Normalise both; corrupt → null.
export function parseStoredRecord(raw: unknown): WatermarkRecord | null {
  if (!raw) return null
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (value && typeof value === 'object' && typeof (value as WatermarkRecord).token === 'string') {
      return value as WatermarkRecord
    }
    return null
  } catch {
    return null
  }
}

function clientIp(request: Request): string {
  // Vercel sets x-vercel-forwarded-for itself; x-forwarded-for is only a
  // fallback for non-Vercel hosting, where it remains spoofable.
  return (
    request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  )
}

// Atomic per-route rate limit via INCR; the 1h window is (re)applied if
// the key somehow has no TTL, so a lost EXPIRE can't block an IP forever.
export async function rateLimited(request: Request, route: 'verify' | 'records'): Promise<boolean> {
  if (!kvConfigured()) return false
  const key = `rl:${route}:${await sha256(clientIp(request))}`
  const count = await kv.incr(key)
  if (count === 1 || (await kv.ttl(key)) === -1) await kv.expire(key, 3600)
  return count > 30
}

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: 'not-configured' | 'collision' }

// NX save: never overwrites an existing token. A re-save of the same
// record (same token + recipient + label) is treated as idempotent success.
export async function saveRecord(record: WatermarkRecord): Promise<SaveResult> {
  if (!kvConfigured()) return { ok: false, reason: 'not-configured' }
  const key = `wm:${record.token}`
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await kv.set(key, JSON.stringify(record), {
      nx: true,
      ex: RECORD_TTL_SECONDS,
    })
    if (res === 'OK') return { ok: true }
    const existing = parseStoredRecord(await kv.get(key))
    if (existing) {
      if (existing.recipientName === record.recipientName && existing.documentLabel === record.documentLabel) {
        return { ok: true }
      }
      return { ok: false, reason: 'collision' }
    }
    // An unreadable value still occupies the key — never overwrite it.
    if ((await kv.exists(key)) === 1) return { ok: false, reason: 'collision' }
    // Key vanished between NX and GET (expiry race) — retry the NX set.
  }
  return { ok: false, reason: 'collision' }
}

export async function getRecord(token: string): Promise<WatermarkRecord | null> {
  if (!kvConfigured()) return null
  return parseStoredRecord(await kv.get(`wm:${token}`))
}
