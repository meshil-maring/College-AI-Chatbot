import { useEffect, useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import { notification } from '../../../lib/notifications/notification.ts'
import { queryClient } from '../../../lib/queryClient.ts'
import { AdminApiError } from '../../../services/admin/http.ts'
import type { AttendanceSaved } from '../../../types/attendance.ts'
import { verified, type FacultySource } from '../shared/facultySource.ts'
import { attendanceKey } from './attendanceQueries.ts'

interface AttendanceChange<Values> {
  source: FacultySource
  offeringId: string
  send: (values: Values) => Promise<AttendanceSaved>
  /** Said once the server has confirmed it, such as "Attendance saved". */
  saved: string
  /** Said when it fails after the page was left; on the page the error stays beside the button. */
  failed: string
  /** True when the page shows the changed records afterwards; otherwise it is left. */
  staysOpen?: boolean
  /** Runs once it is saved, also when the page was left meanwhile. */
  onSaved?: () => void
}

/**
 * Sends one change to a class's attendance at a time. After it, and after a
 * refusal, the pages read the class again: the records, or the viewer's place
 * in the class, have moved on. No page shows what was read before, so nobody
 * takes a saved class for a lost one. Someone who leaves while it is being sent
 * is still told how it ended, unless they have signed out.
 */
export function useAttendanceChange<Values>(change: AttendanceChange<Values>) {
  const { source, offeringId } = change
  const key = attendanceKey(source, offeringId)
  const open = useRef(true)
  const sending = useRef(false)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])
  // Signing out clears every saved read, so one that is left means the same session.
  const isSameSession = () => open.current || queryClient.getQueryCache().findAll({ queryKey: key }).length > 0
  const readAgain = () => {
    queryClient.removeQueries({ queryKey: key, type: 'inactive' })
    return queryClient.invalidateQueries({ queryKey: key })
  }
  const mutation = useMutation(
    {
      mutationFn: async (values: Values) =>
        verified(await change.send(values), source, 'The saved attendance could not be confirmed.'),
      onSuccess: () => {
        change.onSaved?.()
        if (isSameSession()) notification.success(change.saved)
        if (change.staysOpen || !open.current) return readAgain()
        // This page is about to be left, so it is not read again; the next one is.
        queryClient.removeQueries({ queryKey: key })
      },
      onError: (error) => {
        if (!open.current && isSameSession()) notification.requestFailed(change.failed, error)
        if (error instanceof AdminApiError && [403, 404, 409].includes(error.status)) return readAgain()
      },
      onSettled: () => {
        sending.current = false
      },
    },
    queryClient,
  )
  return {
    /** `done` runs only while the page is still open. */
    send(values: Values, done?: () => void) {
      if (sending.current) return
      sending.current = true
      mutation.mutate(values, { onSuccess: done })
    },
    isSending: mutation.isPending,
    error: mutation.error,
    clearError: mutation.reset,
  }
}
