import { kv } from '@vercel/kv'
import { sha256 } from '@/lib/utils/hash'
import type { WatermarkRecord } from './schema'

export const RECORD_TTL_SECONDS = 7776000 // 90 days

export function kvConfigured(): boolean {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
}

// Atomic per-route rate limit via INCR; first hit sets the 1h window.
export async function rateLimited(request: Request, route: 'verify' | 'records'): Promise<boolean> {
  if (!kvConfigured()) return false
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const key = `rl:${route}:${await sha256(ip)}`
  const count = await kv.incr(key)
  if (count === 1) await kv.expire(key, 3600)
  return count > 30
}

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: 'not-configured' | 'collision' }

// NX save: never overwrites an existing token. A re-save of the same
// record (same token + recipient) is treated as idempotent success.
export async function saveRecord(record: WatermarkRecord): Promise<SaveResult> {
  if (!kvConfigured()) return { ok: false, reason: 'not-configured' }
  const key = `wm:${record.token}`
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await kv.set(key, JSON.stringify(record), {
      nx: true,
      ex: RECORD_TTL_SECONDS,
    })
    if (res === 'OK') return { ok: true }
    const existing = await kv.get<string>(key)
    if (existing) {
      const parsed = JSON.parse(existing) as WatermarkRecord
      if (parsed.recipientName === record.recipientName && parsed.documentLabel === record.documentLabel) {
        return { ok: true }
      }
      return { ok: false, reason: 'collision' }
    }
    // Key vanished between NX and GET (expiry race) — retry the NX set.
  }
  return { ok: false, reason: 'collision' }
}

export async function getRecord(token: string): Promise<WatermarkRecord | null> {
  if (!kvConfigured()) return null
  const raw = await kv.get<string>(`wm:${token}`)
  if (!raw) return null
  return (typeof raw === 'string' ? JSON.parse(raw) : raw) as WatermarkRecord
}
