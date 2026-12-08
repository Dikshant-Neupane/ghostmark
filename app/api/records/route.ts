import { NextRequest, NextResponse } from 'next/server'
import { createRecordSchema, toRecord } from '@/lib/records/schema'
import { kvConfigured, rateLimited, saveRecord } from '@/lib/records/store'

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    if (!kvConfigured()) {
      // Honest failure: the PDF is still self-verifying via direct decode.
      return NextResponse.json({ success: false, kvConfigured: false }, { status: 200 })
    }
    if (await rateLimited(request, 'records')) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
    }
    const parsed = createRecordSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.issues },
        { status: 400 },
      )
    }
    const result = await saveRecord(toRecord(parsed.data))
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: 'Token collision — regenerate the document' },
        { status: 409 },
      )
    }
    return NextResponse.json(
      { success: true, kvConfigured: true, token: parsed.data.token },
      { status: 200 },
    )
  } catch (error) {
    console.error('[records] error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
