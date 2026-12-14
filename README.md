# GhostMark

> PDF watermarks you can trace: a visible-in-conversion tile stamp, a machine-readable tracking token, and a metadata mark.

## What it does

GhostMark adds three watermark layers to a PDF, entirely in your browser. Each copy gets a unique tracking token — `GM-` plus 10 Crockford-Base32 characters (e.g. `GM-7X92K4M8PQ`) — so a leaked copy can be traced back to its recipient.

### Three protection layers

1. **Visual tile stamp** — a subtle diagonal tiled stamp (7% opacity, grey) on every page. Low contrast in the PDF; converters that flatten opacity can make it more visible.
2. **Text fingerprint** — a plain `GM_ID:<token>` marker at the bottom of every page (extractable by any text extractor), plus a bonus zero-width encoding hidden in a first-page annotation.
3. **Metadata mark** — the token written to PDF Subject / Keywords and a custom `GhostMarkID` Info field. Recipient name and email are **not** written into PDF metadata.

How much of each layer survives conversion varies by converter — GhostMark does not promise invisible-in-PDF / visible-after-conversion behaviour for any specific converter. In a [conversion test on 2026-12-11](docs/CONVERSION-TEST-2026-12-11.md), the `GM_ID` marker survived LibreOffice PDF -> HTML, Poppler `pdftohtml`, and an HTML -> PDF round trip, while the zero-width annotation copy was stripped by LibreOffice. Real Word and Google Docs conversion is still unverified.

**Your PDF never leaves your device.** Only the tracking record (token, recipient, document label) is sent to the registry when Vercel KV is configured.

## Optional lock (honest limits)

Protect offers two lock modes, applied after all watermark layers, using real PDF Standard Security encryption (AES-256, security handler revision 6, via `@cantoo/pdf-lib`):

- **Edit lock (weak)** — the file opens freely; permission flags deny modify / copy / annotate / assemble (print denied unless you opt in). This is discouragement only: with an empty open password, tools like qpdf strip it instantly.
- **Open + edit lock (recommended)** — recipients need an open password (min 12 chars) just to view the file, plus a different owner password holding edit rights.

Permission flags are respected by Adobe and most office converters, but they are **not DRM**: a file that can be opened can ultimately be converted or stripped by determined tools. Denying print is the default because print-to-PDF produces a clean copy that loses the text and metadata layers; enabling print shows that warning inline. Denying copy/extract can also block screen readers and legitimate text search (content-accessibility extraction remains allowed).

Passwords are handled **client-side only**: never sent to the API, never stored in KV, never logged. The registry records only `locked: true` and the lock mode. **There is no password recovery** — lose the owner password and nobody, including you, can regain edit rights. Locked files can still be verified: Verify detects the encryption, asks for the password, and extracts the layers after unlocking.

## Verifying a leak

Open **Verify**, upload the leaked PDF or paste text copied from a converted document. GhostMark extracts the token directly from the document (direct decode — works even with no registry), then, if KV is configured, looks the token up to show the recipient and issue date, with per-layer matches and a confidence rating.

**Records** lists only the tokens generated in *your* browser (stored in localStorage) — there is no global list of everyone's watermarks.

## API

| Route | Purpose |
|---|---|
| `POST /api/records` | Save a record `{ token, recipientName, recipientEmail?, documentLabel, layersApplied }`. Returns `{ success:false, kvConfigured:false }` when KV is not configured — it never fakes success. Records expire after 90 days. |
| `GET /api/verify?token=GM-...` | Look up a token (legacy UUIDs also accepted). Returns `{ found, kvConfigured, record? }`. |
| `GET /api/health` | `ok` when KV answers a read, `degraded` (HTTP 200) when KV is not configured. Never writes to KV. |
| `POST /api/fingerprint`, `POST /api/verify` | Backwards-compatible wrappers over the two routes above. |

Both registry routes are rate-limited (atomic KV `INCR`, ~30/hour/IP, separate buckets per route).

## Getting started

```bash
git clone https://github.com/Dikshant-Neupane/ghostmark.git
cd ghostmark
npm install
cp .env.example .env.local   # fill in KV values, or leave blank for direct-decode-only mode
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Tech stack

- **Next.js 16** (App Router) + React 19
- **@cantoo/pdf-lib** (maintained pdf-lib fork, client-side processing + AES-256 encryption for the lock feature)
- **pdfjs-dist** (PDF text/metadata extraction for verification, bundled worker — no CDN)
- **Vercel KV** (watermark record storage)
- **TypeScript** (strict mode)
- **Vitest** (token, fingerprint, extractor and watermark round-trip tests)

## Scripts

```bash
npm run dev       # Start development server
npm run build     # Production build
npm run lint      # ESLint check
npm test          # Vitest suite
npx tsc --noEmit  # TypeScript type check
```

## Deployment

1. Push to GitHub
2. Import project in Vercel
3. Add KV database in Vercel Storage tab (environment variables are auto-populated)
4. Deploy

## License

MIT — [Dikshant-Neupane](https://github.com/Dikshant-Neupane)
