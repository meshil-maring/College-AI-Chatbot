/**
 * Server state behind the student dashboard.
 *
 * Reuses the semester-registration, transfer, attendance, marks and timetable query factories so
 * the dashboard shares one cache entry with the full pages it links to. Each read
 * runs only when the student holds the matching grant; the server still
 * enforces every permission and tenant rule.
 */

import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import type { StudentSemester } from '../../../types/semesterRegistration.ts'
import type { TransferRequest } from '../../../types/transfer.ts'
import { isOpenTransfer } from '../../transfers/transferLabels.ts'
import { myAttendanceOptions } from '../attendance/myAttendanceQueries.ts'
import type { AttendanceTerm } from '../attendance/termCount.ts'
import { latestMarks } from '../marks/latestMarks.ts'
import { myMarksOptions } from '../marks/myMarksQueries.ts'
import { studentRegistrationOptions } from '../registration/registrationQueries.ts'
import { subjectTerms } from '../shared/subjectTerms.ts'
import { useAccessDenial } from '../shared/useAccessDenial.ts'
import { useStudentSource } from '../shared/useStudentSource.ts'
import { myTimetableOptions } from '../timetable/myTimetableQueries.ts'
import { studentTransfersOptions } from '../transfer/useStudentTransfers.ts'
import type { StudentView } from '../workspace/studentNavigation.ts'

export type DashboardStatus = 'unavailable' | 'loading' | 'error' | 'loaded'

export interface DashboardRead<T> {
  readonly status: DashboardStatus
  readonly data: T | null
  readonly retry: () => void
}

/** The term the dashboard shows: the one running, else the latest with classes. */
export interface DashboardAttendance {
  readonly term: AttendanceTerm
  readonly minimum: number
}

const MARKS_SHOWN = 4
const SIGNED_OUT = { identity: '', institutionId: '', token: '' }

/** The term running today, otherwise the most recently started one. */
export function pickCurrentSemester(items: readonly StudentSemester[], now = new Date()): StudentSemester | null {
  if (items.length === 0) return null
  const today = now.getTime()
  const running = items.find(
    (item) => new Date(item.start_date).getTime() <= today && today <= new Date(item.end_date).getTime(),
  )
  if (running) return running
  return [...items].sort((a, b) => b.start_date.localeCompare(a.start_date))[0]
}

/** Share of the term that has elapsed, 0–100, or null for unusable dates. */
export function termProgress(semester: StudentSemester, now = new Date()): number | null {
  const start = new Date(semester.start_date).getTime()
  const end = new Date(semester.end_date).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  const ratio = (now.getTime() - start) / (end - start)
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100)
}

function toRead<T>(
  enabled: boolean,
  query: { isPending: boolean; isError: boolean; data: unknown; refetch: () => unknown },
  data: T | null,
): DashboardRead<T> {
  const retry = () => void query.refetch()
  if (!enabled) return { status: 'unavailable', data: null, retry }
  if (query.isError) return { status: 'error', data: null, retry }
  if (query.isPending) return { status: 'loading', data: null, retry }
  return { status: 'loaded', data, retry }
}

/** `can` says which pages the student may open; a read runs only for those. */
export function useDashboardData(can: (view: StudentView) => boolean) {
  const signedIn = useStudentSource()
  const ready = signedIn !== null
  const source = signedIn ?? SIGNED_OUT
  const { identity, institutionId, token } = source
  const mayRead = (view: StudentView) => ready && can(view)

  const semesters = useQuery(
    { ...studentRegistrationOptions(identity, institutionId, token), enabled: mayRead('registration') },
    queryClient,
  )
  const transfers = useQuery(
    { ...studentTransfersOptions(identity, institutionId, token), enabled: mayRead('transfer-requests') },
    queryClient,
  )
  const attendance = useQuery({ ...myAttendanceOptions(source), enabled: mayRead('attendance') }, queryClient)
  const marks = useQuery({ ...myMarksOptions(source), enabled: mayRead('marks') }, queryClient)
  const week = useQuery({ ...myTimetableOptions(source, null), enabled: mayRead('timetable') }, queryClient)
  useAccessDenial(semesters.error)
  useAccessDenial(transfers.error)
  useAccessDenial(attendance.error)
  useAccessDenial(marks.error)
  useAccessDenial(week.error)

  const semester = semesters.data ? pickCurrentSemester(semesters.data.items) : null
  const open: TransferRequest[] = (transfers.data?.requests ?? []).filter((item) => isOpenTransfer(item.status))
  const [term] = subjectTerms(attendance.data?.subjects ?? [])
  const shown: DashboardAttendance | null =
    attendance.data && term ? { term, minimum: attendance.data.minimum_percent } : null
  const [marksTerm] = subjectTerms(marks.data?.subjects ?? [])
  const latest = latestMarks(marksTerm?.subjects ?? [], MARKS_SHOWN)
  return {
    semester: toRead(mayRead('registration'), semesters, semester),
    openTransfers: toRead(mayRead('transfer-requests'), transfers, open),
    attendance: toRead(mayRead('attendance'), attendance, shown),
    marks: toRead(mayRead('marks'), marks, latest),
    week: toRead(mayRead('timetable'), week, week.data ?? null),
  }
}
