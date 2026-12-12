/** Summary cards: designation, teaching, Class In-Charge and, for a Head, waiting decisions. */

import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { BadgeCheck, ClipboardCheck, Presentation, Users } from 'lucide-react'
import type { MyClasses, TaughtClass } from '../../../types/faculty/myClasses.ts'
import type { OwnMemberProfile } from '../../../types/faculty/ownProfile.ts'
import StatCard from '../../workspace/dashboard/StatCard.tsx'
import { sectionTitle, studentCounts, visibleRows } from '../classes/classLabels.ts'
import type { WaitingDecisions } from './useWaitingDecisions.ts'

function Stat({ value, detail }: { value: string; detail?: string }) {
  return (
    <>
      <p className="break-words text-card font-bold tabular-nums text-content">{value}</p>
      {detail ? <p className="break-words text-sm text-muted">{detail}</p> : null}
    </>
  )
}

const Quiet = ({ children }: { children: ReactNode }) => <p className="mt-1 text-sm text-muted">{children}</p>

/** The card's value once its read has loaded; never a zero that was not read. */
function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.isError) return <Quiet>Unable to load</Quiet>
  return query.data === undefined ? <Quiet>Loading…</Quiet> : children(query.data)
}

const counted = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function TeachingStat({ teaching }: { teaching: readonly TaughtClass[] }) {
  const open = visibleRows(teaching, false)
  const now = open.filter((item) => item.status === 'active' && item.period === 'current').length
  const pending = open.filter((item) => item.status === 'pending').length
  const later = open.length - now - pending
  const notes = [pending && `${pending} waiting for approval`, later && `${later} starting later`].filter(Boolean)
  return <Stat value={counted(now, 'class', 'classes')} detail={notes.join(' · ') || 'This term'} />
}

function InChargeStat({ data }: { data: MyClasses }) {
  const sections = visibleRows(data.sections, false).filter((item) => item.is_in_charge)
  if (!sections.length) return <Quiet>Not assigned</Quiet>
  if (sections.length === 1) return <Stat value={sectionTitle(sections[0])} detail={studentCounts(sections[0])} />
  return <Stat value={counted(sections.length, 'section')} detail={sections.map(sectionTitle).join(', ')} />
}

function DecisionsStat({ decisions }: { decisions: WaitingDecisions }) {
  return (
    <Loaded query={decisions.transfers}>
      {(transfers) => (
        <Loaded query={decisions.teaching}>
          {(teaching) => {
            const kinds = [
              transfers && counted(transfers, 'transfer'),
              teaching && counted(teaching, 'teaching request'),
            ]
            return (
              <Stat
                value={counted(transfers + teaching, 'request')}
                detail={kinds.filter(Boolean).join(' · ') || 'Nothing is waiting'}
              />
            )
          }}
        </Loaded>
      )}
    </Loaded>
  )
}

export default function FacultyStats({
  profile,
  classes,
  decisions,
}: {
  profile: UseQueryResult<OwnMemberProfile>
  /** Null when the member may not read students. */
  classes: UseQueryResult<MyClasses> | null
  /** Null unless the member currently heads a department. */
  decisions: WaitingDecisions | null
}) {
  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${decisions ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
      <StatCard icon={BadgeCheck} label="Designation">
        <Loaded query={profile}>
          {(data) =>
            data.common ? (
              <Stat value={data.common.designation} detail={data.primary_department?.name} />
            ) : (
              <Quiet>Not added yet</Quiet>
            )
          }
        </Loaded>
      </StatCard>
      {classes ? (
        <>
          <StatCard icon={Presentation} label="You teach">
            <Loaded query={classes}>{(data) => <TeachingStat teaching={data.teaching} />}</Loaded>
          </StatCard>
          <StatCard icon={Users} label="Class In-Charge">
            <Loaded query={classes}>{(data) => <InChargeStat data={data} />}</Loaded>
          </StatCard>
        </>
      ) : null}
      {decisions ? (
        <StatCard icon={ClipboardCheck} label="To decide">
          <DecisionsStat decisions={decisions} />
        </StatCard>
      ) : null}
    </div>
  )
}
