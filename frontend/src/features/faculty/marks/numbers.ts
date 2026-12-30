/** The highest maximum the server accepts. */
export const HIGHEST_MARK = 1000

/** "17.5", "17,5" or "17." as a number from 0, with at most two decimals; null for anything else. */
export function readNumber(text: string): number | null {
  const typed = text.trim().replace(',', '.')
  return /^\d{1,4}(\.\d{0,2})?$/.test(typed) ? Number(typed) : null
}
