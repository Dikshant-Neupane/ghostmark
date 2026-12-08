import { extractFromText } from './extractor'

// Legacy helper kept for existing imports.
export function extractWatermarkId(text: string): string | null {
  return extractFromText(text).token
}
