import { NextResponse } from 'next/server'
import { kv } from '@vercel/kv'
import { kvConfigured } from '@/lib/records/store'

export async function GET(): Promise<NextResponse> {
  if (!kvConfigured()) {
    return NextResponse.json({ status: 'degraded', kv: 'not configured' }, { status: 200 })
  }
  try {
    // Read-only probe — a health check must not write to KV.
    await kv.get('health-check')
    return NextResponse.json({ status: 'ok', kv: 'connected' })
  } catch (error) {
    // Log details server-side only; clients get a generic message.
    console.error('[health] KV probe failed:', error)
    return NextResponse.json(
      { status: 'error', kv: 'not connected', message: 'KV probe failed' },
      { status: 500 },
    )
  }
}
