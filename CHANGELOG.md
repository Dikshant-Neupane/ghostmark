# Changelog

## 2026-12-08 — audit fixes
- Fixed rotated-page and CropBox-page watermark placement (text layer was
  unrecoverable on rotated pages), all-layers-off now refuses instead of
  issuing an untraceable PDF, registry re-save no longer crashes on
  KV's auto-deserialised values, Protect reports registry-save failures
  honestly, blog pages fixed for Next 16, CI now runs the test suite.
- Removed dead code and the unused `uuid` dependency; security headers
  tightened. Full detail: `docs/AUDIT-2026-12-08.md`.

## 2026-12-08 — Plan v2 rebuild
- GM token registry on Vercel KV, rebuilt watermark engine, two-mode
  AES-256 PDF lock, pdfjs verifier with paste-text and password-unlock
  paths, local-only Records page.
