import { decodeZeroWidth } from '../watermark/unicodeFingerprint'
import { TOKEN_PATTERN, UUID_PATTERN } from '../records/token'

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

function none(): ExtractionResult {
  return { token: null, watermarkId: null, method: 'none', layersMatched: [] }
}

function hit(token: string, method: ExtractMethod, layers: ExtractionResult['layersMatched']): ExtractionResult {
  return { token, watermarkId: token, method, layersMatched: layers }
}

// Priority: explicit GM_ID marker > GhostMarkID > id: metadata > bare
// token > legacy UUID > zero-width decode.
export function extractFromText(rawText: string): ExtractionResult {
  let m = rawText.match(new RegExp(`GM_ID:(${TOKEN_SRC})`))
  if (m) return hit(m[1], 'gm-id', ['text'])

  m = rawText.match(new RegExp(`GhostMarkID[:\\s]+(${TOKEN_SRC}|${UUID_SRC})`, 'i'))
  if (m) return hit(m[1], 'ghostmark-id', ['metadata'])

  m = rawText.match(new RegExp(`id:(${TOKEN_SRC}|${UUID_SRC})`, 'i'))
  if (m) return hit(m[1], 'metadata', ['metadata'])

  m = rawText.match(new RegExp(TOKEN_SRC))
  if (m) return hit(m[0], 'token', ['text'])

  m = rawText.match(new RegExp(UUID_SRC, 'i'))
  if (m) return hit(m[0], UUID_PATTERN.test(m[0]) ? 'legacy-uuid' : 'legacy-uuid', [])

  const decoded = decodeZeroWidth(rawText)
  if (decoded) {
    return hit(decoded, 'unicode', TOKEN_PATTERN.test(decoded) ? [] : [])
  }
  return none()
}
