# Security Policy

## Reporting a vulnerability

Email the maintainer via the contact on the GitHub profile, or open a
private security advisory on this repository. Please do not open a public
issue for a vulnerability.

## Security model — and its known limits

- PDF processing is client-side; document bytes never reach the server.
- Lock passwords are client-side only: never transmitted, stored, or logged.
- The registry (`/api/records`, `/api/verify`) is unauthenticated by design
  (no accounts). Consequences, accepted and documented:
  - A tracking token is a bearer identifier: anyone who knows a token can
    look up the recipient it was issued to. Tokens carry ~50 bits of
    entropy and lookups are rate-limited (~30/hour/IP), so enumeration is
    not practical, but a token must be treated like a case number, not a
    password.
  - Registration is first-come-first-served (KV NX): someone who learns a
    token before its owner registers it could register it under a different
    name. Protect registers immediately after generation, so the window is
    small; deployments that need stronger guarantees should put the
    registry behind their own authentication.
- Permission-flag locks (edit lock) are discouragement only and are
  strippable by design of the PDF standard; see the README's lock section.

## Conversion survival — tested limits (2026-12-11)

A 2-page sample watermarked with all three layers (token
`GM-DWA77Y2N72`) was run through real converters. Full record:
[docs/CONVERSION-TEST-2026-12-11.md](docs/CONVERSION-TEST-2026-12-11.md).

- The plain `GM_ID:<token>` text marker survived LibreOffice PDF -> HTML
  (both pages), Poppler `pdftohtml`, and an HTML -> PDF round trip.
- The zero-width annotation fingerprint was **stripped** by LibreOffice
  (0 chars survived). After conversion, the `GM_ID` marker — not the
  zero-width layer — is what carries the token.
- Microsoft Word and Google Docs conversion remains **unverified**
  (LibreOffice has no PDF -> DOCX export filter). No layer is guaranteed
  to survive any specific converter.
