// GM token: GM- + 10 Crockford-Base32 chars (~50 bits) from a CSPRNG.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford: no I, L, O, U

export const TOKEN_PATTERN = /^GM-[0-9A-HJ-KM-NP-TV-Z]{10}$/
export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function generateToken(): string {
  const bytes = new Uint8Array(10)
  crypto.getRandomValues(bytes)
  // 256 % 32 === 0, so byte % 32 is uniform over the alphabet.
  const chars = Array.from(bytes, (b) => ALPHABET[b % 32]).join('')
  return `GM-${chars}`
}

export function isValidToken(value: string): boolean {
  return TOKEN_PATTERN.test(value) || UUID_PATTERN.test(value)
}
