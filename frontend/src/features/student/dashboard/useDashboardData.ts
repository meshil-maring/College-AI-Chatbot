/**
 * Server state behind the student dashboard.
 *
 * Reuses the semester-registration, transfer and attendance query factories so
 * the dashboard shares one cache entry with the full pages it links to. Each read
 * runs only when the student holds the matching grant; the server still
 * enforces every permission and tenant rule.
 */

import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import type { StudentSemester } from '../../../types/semesterRegistration.ts'
import type { TransferRequest } from '../../../types/transfer.ts'
import { isOpenTransfer } from '../../transfers/transferLabels.ts'
import { attendanceTerms, type AttendanceTerm } from '../attendance/attendanceTerms.ts'
import { myAttendanceOptions } from '../attendance/myAttendanceQueries.ts'
import { studentRegistrationOptions } from '../registration/registrationQueries.ts'
import { useAccessDenial } from '../shared/useAccessDenial.ts'
import { useStudentSource } from '../shared/useStudentSource.ts'
import { studentTransfersOptions } from '../transfer/useStudentTransfers.ts'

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

export function useDashboardData(canReadRegistration: boolean, canReadTransfers: boolean, canReadAttendance: boolean) {
  const signedIn = useStudentSource()
  const ready = signedIn !== null
  const source = signedIn ?? SIGNED_OUT
  const { identity, institutionId, token } = source

  const semesters = useQuery(
    { ...studentRegistrationOptions(identity, institutionId, token), enabled: ready && canReadRegistration },
    queryClient,
  )
  const transfers = useQuery(
    { ...studentTransfersOptions(identity, institutionId, token), enabled: ready && canReadTransfers },
    queryClient,
  )
  const attendance = useQuery({ ...myAttendanceOptions(source), enabled: ready && canReadAttendance }, queryClient)
  useAccessDenial(semesters.error)
  useAccessDenial(transfers.error)
  useAccessDenial(attendance.error)

  const semester = semesters.data ? pickCurrentSemester(semesters.data.items) : null
  const open: TransferRequest[] = (transfers.data?.requests ?? []).filter((item) => isOpenTransfer(item.status))
  const [term] = attendanceTerms(attendance.data?.subjects ?? [])
  const shown: DashboardAttendance | null =
    attendance.data && term ? { term, minimum: attendance.data.minimum_percent } : null
  return {
    semester: toRead(ready && canReadRegistration, semesters, semester),
    openTransfers: toRead(ready && canReadTransfers, transfers, open),
    attendance: toRead(ready && canReadAttendance, attendance, shown),
  }
}
