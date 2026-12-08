'use client'

import { useState, useRef } from 'react'
import { Navbar } from '@/components/Navbar'
import { extractFromText } from '@/lib/verify/extractor'
import { scanPdf, LockedPdfError } from '@/lib/verify/scanPdf'
import { validatePDFFile } from '@/lib/security/fileValidator'

interface RegistryRecord {
  token: string
  recipientName: string
  recipientEmail?: string
  documentLabel: string
  createdAt: string
  layersApplied: string[]
}

interface Report {
  token: string
  layersMatched: string[]
  confidence: 'high' | 'medium'
  record: RegistryRecord | null
  kvConfigured: boolean
}

export default function VerifyPage() {
  const [mode, setMode] = useState<'pdf' | 'paste'>('pdf')
  const [file, setFile] = useState<File | null>(null)
  const [pasted, setPasted] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [report, setReport] = useState<Report | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [needsPassword, setNeedsPassword] = useState(false)
  const [pdfPassword, setPdfPassword] = useState('')
  const [lockedNote, setLockedNote] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const lookup = async (token: string, layersMatched: string[], method: string) => {
    let record: RegistryRecord | null = null
    let kvConfigured = true
    try {
      const res = await fetch(`/api/verify?token=${encodeURIComponent(token)}`)
      const data = await res.json()
      kvConfigured = data.kvConfigured !== false
      if (data.found) record = data.record as RegistryRecord
    } catch { kvConfigured = false }
    setReport({
      token,
      layersMatched,
      // Metadata or a plain GM_ID marker is strong; zero-width alone is weaker.
      confidence: method === 'unicode' ? 'medium' : 'high',
      record,
      kvConfigured,
    })
  }

  const handleVerify = async () => {
    setIsLoading(true); setError(''); setReport(null); setNotFound(false)
    try {
      if (mode === 'paste') {
        const r = extractFromText(pasted)
        if (!r.token) { setNotFound(true); return }
        await lookup(r.token, r.layersMatched, r.method)
        return
      }
      if (!file) return
      const validation = await validatePDFFile(file)
      if (!validation.valid) throw new Error(validation.error ?? 'Invalid PDF file.')
      const scan = await scanPdf(await file.arrayBuffer(), pdfPassword || undefined)
      setLockedNote(scan.locked)
      if (!scan.token) { setNotFound(true); return }
      await lookup(scan.token, scan.layersMatched, scan.method)
    } catch (err) {
      console.error(err)
      if (err instanceof LockedPdfError) { setNeedsPassword(true); setError('Locked — enter the PDF password to scan this file.'); return }
      setError(err instanceof Error ? err.message : 'An error occurred while verifying the file.')
    } finally {
      setIsLoading(false)
    }
  }

  const reset = () => { setFile(null); setPasted(''); setReport(null); setNotFound(false); setError(''); setNeedsPassword(false); setPdfPassword(''); setLockedNote(false) }

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[var(--color-bg-primary)] flex flex-col items-center p-6">
        <div className="w-full max-w-xl text-center mb-8 mt-10">
          <h1 className="text-3xl font-bold text-[var(--color-text-primary)] mb-4 font-serif">Verify a document.</h1>
          <p className="text-[var(--color-text-secondary)] mb-6">
            Upload a suspicious PDF, or paste text copied from a converted Word / Google Docs file, to trace its tracking token.
          </p>

          <div className="flex gap-2 justify-center mb-6">
            {(['pdf', 'paste'] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); reset() }}
                className={`px-4 py-2 rounded-lg text-sm font-medium border ${mode === m ? 'bg-[var(--color-text-primary)] text-[var(--color-bg-primary)]' : 'border-[var(--color-border-medium)] text-[var(--color-text-secondary)]'}`}>
                {m === 'pdf' ? 'Upload PDF' : 'Paste text'}
              </button>
            ))}
          </div>

          {mode === 'pdf' ? (
            <div
              role="button"
              tabIndex={0}
              aria-label="Upload a PDF file to verify"
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click() } }}
              className="w-full border-2 border-dashed border-[var(--color-border-medium)] bg-[var(--color-bg-secondary)] rounded-xl p-12 flex flex-col items-center justify-center cursor-pointer hover:border-[var(--color-accent)]"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))) { setFile(f); setReport(null); setNotFound(false); setError('') } }}
              onClick={() => fileInputRef.current?.click()}
            >
              <h3 className="text-lg font-medium text-[var(--color-text-primary)] mb-2">{file ? file.name : 'Drop suspicious PDF here'}</h3>
              <p className="text-sm text-[var(--color-text-muted)]">{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB — click to change` : 'or click to browse local files'}</p>
              <input type="file" accept="application/pdf" className="hidden" ref={fileInputRef}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setReport(null); setNotFound(false); setError('') } }} />
            </div>
          ) : (
            <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={8}
              aria-label="Paste text copied from the leaked document"
              placeholder="Paste text copied from the leaked document…"
              className="w-full border border-[var(--color-border-medium)] bg-[var(--color-bg-secondary)] rounded-xl p-4 text-sm text-left" />
          )}

          {needsPassword && mode === 'pdf' && (
            <input type="password" value={pdfPassword} onChange={(e) => setPdfPassword(e.target.value)}
              placeholder="PDF password" autoComplete="off" aria-label="PDF password"
              className="mt-4 w-full border border-[var(--color-border-medium)] bg-[var(--color-bg-secondary)] rounded-lg p-3 text-sm" />
          )}
          {lockedNote && !needsPassword && (
            <div className="mt-4 p-3 bg-amber-50 text-amber-800 rounded-lg text-xs">This PDF is locked (permission-encrypted). It was unlocked for scanning with its empty open password; layers were extracted normally.</div>
          )}
          {error && <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}

          {!report && !notFound && (
            <button onClick={handleVerify} disabled={isLoading || (mode === 'pdf' ? !file : !pasted.trim())}
              className="mt-6 w-full bg-[var(--color-text-primary)] text-[var(--color-bg-primary)] font-medium py-3 rounded-lg disabled:opacity-50">
              {isLoading ? 'Extracting forensic layers…' : 'Run Verification Scan'}
            </button>
          )}

          {notFound && (
            <div className="mt-6 bg-[var(--color-bg-secondary)] border border-[var(--color-border-light)] rounded-xl p-6">
              <h3 className="text-lg font-bold text-[var(--color-text-primary)] mb-2">No GhostMark detected</h3>
              <p className="text-sm text-[var(--color-text-secondary)]">No tracking token was found. The file may be an original copy, or its layers were stripped in conversion.</p>
              <button onClick={reset} className="mt-4 text-sm font-medium border border-[var(--color-border-medium)] rounded-lg px-4 py-2">Try again</button>
            </div>
          )}

          {report && (
            <div className="mt-6 text-left bg-[var(--color-bg-secondary)] border border-[var(--color-border-light)] rounded-xl p-6">
              <h3 className="text-lg font-bold text-[var(--color-text-primary)] mb-4">Token found — direct decode</h3>
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-xs uppercase font-semibold text-[var(--color-text-muted)] mb-1">Tracking token</p><p className="text-sm font-bold">{report.token}</p></div>
                <div><p className="text-xs uppercase font-semibold text-[var(--color-text-muted)] mb-1">Confidence</p><p className="text-sm font-medium capitalize">{report.confidence}</p></div>
                <div className="col-span-2"><p className="text-xs uppercase font-semibold text-[var(--color-text-muted)] mb-1">Layers matched</p><p className="text-sm">{report.layersMatched.length ? report.layersMatched.join(', ') : 'token pattern only'}</p></div>
                {report.record ? (
                  <>
                    <div><p className="text-xs uppercase font-semibold text-[var(--color-text-muted)] mb-1">Recipient</p><p className="text-sm font-medium">{report.record.recipientName}</p></div>
                    <div><p className="text-xs uppercase font-semibold text-[var(--color-text-muted)] mb-1">Recipient email</p><p className="text-sm font-medium">{report.record.recipientEmail ?? '—'}</p></div>
                    <div><p className="text-xs uppercase font-semibold text-[var(--color-text-muted)] mb-1">Document</p><p className="text-sm">{report.record.documentLabel}</p></div>
                    <div><p className="text-xs uppercase font-semibold text-[var(--color-text-muted)] mb-1">Issued</p><p className="text-sm">{new Date(report.record.createdAt).toLocaleString()}</p></div>
                  </>
                ) : (
                  <p className="col-span-2 text-sm text-[var(--color-text-secondary)]">
                    {report.kvConfigured
                      ? 'This token was decoded directly from the document but has no registry record (it may have expired after 90 days).'
                      : 'Registry lookup unavailable (Vercel KV not configured) — the token above was decoded directly from the document.'}
                  </p>
                )}
              </div>
              <button onClick={reset} className="mt-6 w-full text-sm font-medium border border-[var(--color-border-medium)] rounded-lg py-2">Verify another</button>
            </div>
          )}
        </div>
      </main>
    </>
  )
}
