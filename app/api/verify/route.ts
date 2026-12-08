import { NextRequest, NextResponse } from 'next/server'
import { tokenSchema } from '@/lib/records/schema'
import { getRecord, kvConfigured, rateLimited } from '@/lib/records/store'

async function lookup(request: NextRequest, token: string): Promise<NextResponse> {
  if (!tokenSchema.safeParse(token).success) {
    return NextResponse.json({ error: 'Invalid token format' }, { status: 400 })
  }
  if (!kvConfigured()) {
    return NextResponse.json({ found: false, kvConfigured: false }, { status: 200 })
  }
  if (await rateLimited(request, 'verify')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  const record = await getRecord(token)
  if (!record) {
    return NextResponse.json({ found: false, kvConfigured: true }, { status: 200 })
  }
  // Never expose internal fields (no ipHash is stored on the record).
  return NextResponse.json(
    {
      found: true,
      kvConfigured: true,
      record: {
        token: record.token,
        recipientName: record.recipientName,
        recipientEmail: record.recipientEmail,
        documentLabel: record.documentLabel,
        createdAt: record.createdAt,
        layersApplied: record.layersApplied,
        locked: record.locked ?? false,
        lockMode: record.lockMode,
      },
    },
    { status: 200 },
  )
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    return await lookup(request, request.nextUrl.searchParams.get('token') ?? '')
  } catch (error) {
    console.error('[verify] error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}

// Backwards-compatible wrapper for the old POST { watermarkId } callers.
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body = (await request.json()) as { watermarkId?: string; token?: string }
    const res = await lookup(request, body.token ?? body.watermarkId ?? '')
    if (res.status !== 200) return res
    const data = (await res.clone().json()) as {
      found: boolean
      kvConfigured: boolean
      record?: {
        recipientName: string
        recipientEmail?: string
        documentLabel: string
        createdAt: string
      }
    }
    if (!data.found || !data.record) {
      return NextResponse.json(
        { found: false, kvConfigured: data.kvConfigured },
        { status: 200 },
      )
    }
    return NextResponse.json(
      {
        found: true,
        kvConfigured: true,
        recipientName: data.record.recipientName,
        recipientEmail: data.record.recipientEmail,
        originalFilename: data.record.documentLabel,
        createdAt: data.record.createdAt,
      },
      { status: 200 },
    )
  } catch (error) {
    console.error('[verify] error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
