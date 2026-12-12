import { useContext, useEffect } from 'react'
import { AdminApiError } from '../../../services/admin/http.ts'
import { StudentAccessContext, type StudentAccessDenial } from './useStudentResource.ts'

const DENIALS: readonly string[] = ['STUDENT_NOT_APPROVED', 'STUDENT_INACTIVE', 'ACCOUNT_INACTIVE']

/** Lets the shell replace its views when an academic read or change says the account may not use them. */
export function useAccessDenial(error: unknown) {
  const report = useContext(StudentAccessContext)
  useEffect(() => {
    if (error instanceof AdminApiError && DENIALS.includes(error.code ?? ''))
      report?.(error.code as StudentAccessDenial)
  }, [error, report])
}
