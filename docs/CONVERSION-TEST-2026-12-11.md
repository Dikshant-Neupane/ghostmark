# GhostMark conversion test — 2026-12-11

Sample: 2-page PDF watermarked with the real engine (all 3 layers),
token `GM-DWA77Y2N72`, stamp "CONFIDENTIAL - DIKSHANT".

## Results

- **Original PDF (pdftotext):** token found 2x (once per page, `GM_ID`
  marker). Metadata carries it too (Subject, Keywords).
- **LibreOffice PDF -> HTML:** `GM_ID` token survived on both pages (2x).
  Visual stamp text present 24x. Zero-width fingerprint: 0 chars —
  stripped by this converter.
- **Poppler pdftohtml:** token found 4x.
- **Round trip (LibreOffice HTML -> PDF, then pdftotext):** token still
  found 2x.

## Honest limits

- LibreOffice cannot export PDF -> DOCX (no export filter), so real
  Microsoft Word and Google Docs conversion remains **unverified**. This
  test answers "does any real converter preserve the token", not the
  Word/Docs question specifically.
- The zero-width layer did not survive LibreOffice. After conversion, the
  plain `GM_ID` text marker is the layer doing the work — the zero-width
  annotation copy is a bonus layer for the original PDF, not a
  conversion-survival mechanism.
