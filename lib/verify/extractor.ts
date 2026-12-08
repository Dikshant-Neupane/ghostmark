import { decodeZeroWidth } from '../watermark/unicodeFingerprint'

export type ExtractMethod =
  | 'gm-id' | 'token' | 'ghostmark-id' | 'metadata' | 'unicode' | 'legacy-uuid' | 'none'

export interface ExtractionResult {
  token: string | null
  watermarkId: string | null // legacy alias of token
  method: ExtractMethod
  layersMatched: ('visual' | 'text' | 'metadata')[]
}

const TOKEN_SRC = 'GM-[0-9A-HJ-KM-NP-TV-Z]{10}'
const UUID_SRC = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
// Boundary guards: an 11+ char GM- string or a token glued to a word must
// not yield a truncated / accidental match.
const TOKEN_RE = new RegExp(`(?<![0-9A-Za-z-])(${TOKEN_SRC})(?![0-9A-Za-z])`)
const UUID_RE = new RegExp(`(?<![0-9A-Za-z-])(${UUID_SRC})(?![0-9A-Za-z-])`, 'i')

function none(): ExtractionResult {
  return { token: null, watermarkId: null, method: 'none', layersMatched: [] }
}

function hit(token: string, method: ExtractMethod, layers: ExtractionResult['layersMatched']): ExtractionResult {
  return { token, watermarkId: token, method, layersMatched: layers }
}

// Priority: explicit GM_ID marker > GhostMarkID > id: metadata > bare
// token > legacy UUID > zero-width decode.
export function extractFromText(rawText: string): ExtractionResult {
  let m = rawText.match(new RegExp(`GM_ID:(${TOKEN_SRC})(?![0-9A-Za-z])`))
  if (m) return hit(m[1], 'gm-id', ['text'])

  m = rawText.match(new RegExp(`GhostMarkID[:\\s]+(${TOKEN_SRC}|${UUID_SRC})(?![0-9A-Za-z-])`, 'i'))
  if (m) return hit(m[1], 'ghostmark-id', ['metadata'])

  m = rawText.match(new RegExp(`id:(${TOKEN_SRC}|${UUID_SRC})(?![0-9A-Za-z-])`, 'i'))
  if (m) return hit(m[1], 'metadata', ['metadata'])

  m = rawText.match(TOKEN_RE)
  if (m) return hit(m[1], 'token', ['text'])

  m = rawText.match(UUID_RE)
  if (m) return hit(m[1], 'legacy-uuid', [])

  const decoded = decodeZeroWidth(rawText)
  if (decoded) return hit(decoded, 'unicode', ['text'])

  return none()
}
