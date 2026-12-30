import type { AssessmentDetails, AssessmentKind, MarksClass } from '../../../../types/faculty/classMarks.ts'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import { HIGHEST_MARK, readNumber } from '../numbers.ts'

/** The details as they are typed. */
export interface DetailsText {
  name: string
  kind: AssessmentKind
  held_on: string
  maximum: string
  pass_mark: string
}

export const detailsText = (item: AssessmentDetails): DetailsText => ({
  name: item.name,
  kind: item.kind,
  held_on: item.held_on,
  maximum: String(item.maximum),
  pass_mark: item.pass_mark === null ? '' : String(item.pass_mark),
})

interface Limits extends Pick<MarksClass, 'held_from' | 'held_until'> {
  /** The day it already has, which it may always keep. */
  heldOn?: string
  /** The highest mark a student already has. */
  highest?: number
}

export type ReadDetails = { details: AssessmentDetails } | { problem: string; field: keyof DetailsText }

/** The details to send, or the first thing to put right and the field it is in. */
export function readDetails(text: DetailsText, limits: Limits): ReadDetails {
  const { held_from: from, held_until: until, heldOn, highest = 0 } = limits
  const name = text.name.trim()
  if (!name) return { field: 'name', problem: 'Enter a name, such as "Test 1".' }
  const inTerm = text.held_on >= from && text.held_on <= until
  if (!text.held_on || !(inTerm || text.held_on === heldOn))
    return { field: 'held_on', problem: `Choose a day from ${formatDay(from)} to ${formatDay(until)}.` }
  const maximum = readNumber(text.maximum)
  if (!maximum || maximum > HIGHEST_MARK)
    return { field: 'maximum', problem: `Enter the maximum marks, a number above 0 and up to ${HIGHEST_MARK}.` }
  if (maximum < highest)
    return { field: 'maximum', problem: `A student already has ${highest}. The maximum cannot be lower.` }
  const passMark = text.pass_mark.trim() ? readNumber(text.pass_mark) : null
  if (text.pass_mark.trim() && (!passMark || passMark > maximum))
    return { field: 'pass_mark', problem: `Enter a pass mark above 0 and up to ${maximum}, or leave it empty.` }
  return { details: { name, kind: text.kind, held_on: text.held_on, maximum, pass_mark: passMark } }
}
