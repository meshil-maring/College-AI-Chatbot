/** Top row of summary cards: program, semester, attendance and CGPA. */

import { FileText, GraduationCap, Layers, Percent, type LucideIcon } from 'lucide-react'
import type { StudentSemester } from '../../../types/semesterRegistration.ts'
import { Badge } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { attendancePercent, attendedLabel } from '../../attendance/attendanceLabels.ts'
import { sectionLabel } from '../../transfers/transferLabels.ts'
import StatCard from '../../workspace/dashboard/StatCard.tsx'
import { termCount } from '../attendance/attendanceTerms.ts'
import { ComingSoonBadge } from './DashboardStates.tsx'
import { termProgress, type DashboardAttendance, type DashboardRead } from './useDashboardData.ts'

function Placeholder({ read, unavailable }: { read: DashboardRead<unknown>; unavailable: string }) {
  const text = read.status === 'loading' ? 'Loading…' : read.status === 'error' ? 'Unable to load' : unavailable
  return <p className="mt-1 text-sm text-muted">{text}</p>
}

function ProgramCard({ semester }: { semester: DashboardRead<StudentSemester | null> }) {
  const term = semester.data
  return (
    <StatCard icon={GraduationCap} label="Program">
      {term ? (
        <>
          <p className="truncate text-card font-bold text-content" title={term.program_name}>
            {term.program_name}
          </p>
          <p className="truncate text-sm text-muted">
            {term.batch_name} · {sectionLabel(term.section_name)}
          </p>
        </>
      ) : (
        <Placeholder read={semester} unavailable="Not assigned yet" />
      )}
    </StatCard>
  )
}

function SemesterCard({ semester }: { semester: DashboardRead<StudentSemester | null> }) {
  const term = semester.data
  const progress = term ? termProgress(term) : null
  return (
    <StatCard icon={Layers} label="Semester">
      {term ? (
        <>
          <p className="truncate text-card font-bold text-content">{term.program_semester_name}</p>
          {progress !== null ? (
            <div className="mt-2 flex items-center gap-2">
              <div
                role="progressbar"
                aria-label="Term progress"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 flex-1 overflow-hidden rounded-full bg-raised"
              >
                <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-xs text-muted">{progress}%</span>
            </div>
          ) : null}
        </>
      ) : (
        <Placeholder read={semester} unavailable="Not assigned yet" />
      )}
    </StatCard>
  )
}

/** The share of all classes held in the term, and how many subjects are low. */
function AttendanceCard({ attendance }: { attendance: DashboardRead<DashboardAttendance | null> }) {
  const { data } = attendance
  const count = data && termCount(data.term)
  const low = data?.term.subjects.filter((subject) => subject.is_low).length
  return (
    <StatCard icon={Percent} label="Attendance">
      {data && count?.held_count ? (
        <>
          <p className="text-card font-bold tabular-nums text-content">{attendancePercent(count)}%</p>
          <p className="text-sm break-words text-muted">
            {attendedLabel(count)} {data.term.period === 'current' ? 'this term' : `in ${data.term.title}`}
          </p>
          {low ? (
            <p className="mt-1">
              <Badge tone="warning">
                Low in {low} {low === 1 ? 'subject' : 'subjects'}
              </Badge>
            </p>
          ) : null}
        </>
      ) : (
        <Placeholder
          read={attendance}
          unavailable={attendance.status === 'unavailable' ? 'Not available' : 'No classes marked yet'}
        />
      )}
    </StatCard>
  )
}

function ComingSoonCard({ icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <StatCard icon={icon} label={label}>
      <p className="text-card font-bold text-muted" aria-hidden="true">
        —
      </p>
      <div className="mt-1">
        <ComingSoonBadge />
      </div>
    </StatCard>
  )
}

export default function DashboardStats({
  semester,
  attendance,
}: {
  semester: DashboardRead<StudentSemester | null>
  attendance: DashboardRead<DashboardAttendance | null>
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <ProgramCard semester={semester} />
      <SemesterCard semester={semester} />
      <AttendanceCard attendance={attendance} />
      <ComingSoonCard icon={FileText} label="CGPA" />
    </div>
  )
}
