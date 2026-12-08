'use client'

import { useState, useSyncExternalStore } from 'react'
import { Navbar } from '@/components/Navbar'

interface LocalRecord {
  token: string
  recipientName: string
  documentLabel: string
  createdAt: string
}

// Stable subscribe: localStorage doesn't emit change events in-tab.
const subscribeNoop = () => () => {}

// Local-only audit list: tokens generated in this browser, kept in
// localStorage. There is deliberately no global server-side listing.
export default function RecordsPage() {
  const [status, setStatus] = useState<Record<string, string>>({})
  // localStorage is the external store; server snapshot is empty.
  const raw = useSyncExternalStore(
    subscribeNoop,
    () => localStorage.getItem('ghostmark-records') ?? '[]',
    () => '[]',
  )
  let records: LocalRecord[] = []
  try { records = JSON.parse(raw) as LocalRecord[] } catch { records = [] }

  const recheck = async (token: string) => {
    setStatus((s) => ({ ...s, [token]: 'checking…' }))
    try {
      const res = await fetch(`/api/verify?token=${encodeURIComponent(token)}`)
      const data = await res.json()
      setStatus((s) => ({
        ...s,
        [token]: data.found
          ? `in registry — ${data.record.recipientName}`
          : data.kvConfigured === false ? 'KV not configured' : 'not in registry (may have expired)',
      }))
    } catch { setStatus((s) => ({ ...s, [token]: 'lookup failed' })) }
  }

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[var(--color-bg-primary)] p-6">
        <div className="max-w-2xl mx-auto mt-10">
          <h1 className="text-3xl font-bold font-serif text-[var(--color-text-primary)] mb-3">Your watermark records</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mb-8">
            Tokens generated in this browser only. This list never leaves your device; re-checking asks the registry about that single token.
          </p>
          {records.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">No records yet — protect a document first.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {records.map((r) => (
                <div key={r.token} className="bg-[var(--color-bg-secondary)] border border-[var(--color-border-light)] rounded-xl p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-sm">{r.token}</p>
                    <p className="text-xs text-[var(--color-text-secondary)]">{r.recipientName} · {r.documentLabel} · {new Date(r.createdAt).toLocaleString()}</p>
                    {status[r.token] && <p className="text-xs mt-1">{status[r.token]}</p>}
                  </div>
                  <button onClick={() => recheck(r.token)} className="text-xs font-medium border border-[var(--color-border-medium)] rounded-lg px-3 py-2 shrink-0">Re-check</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </>
  )
}
