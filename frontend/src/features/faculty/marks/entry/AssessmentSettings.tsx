import { useState } from 'react'
import { navigateTo } from '../../../../lib/navigation.ts'
import { changeAssessment, removeAssessment } from '../../../../services/academics/classMarksApi.ts'
import type { AssessmentDetails, AssessmentRecord } from '../../../../types/faculty/classMarks.ts'
import { BUTTON_CLASS, DANGER_BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { SectionCard } from '../../../student/shared/SectionState.tsx'
import { classMarksPath } from '../../classes/classRoutes.ts'
import ConfirmDialog from '../../shared/ConfirmDialog.tsx'
import type { FacultySource } from '../../shared/facultySource.ts'
import DetailsForm from '../details/DetailsForm.tsx'
import { useMarksChange } from '../useMarksChange.ts'
import { dropEntries } from './useEntries.ts'

/** Changes the name, day, maximum or pass mark, or removes the whole test. */
export default function AssessmentSettings({ source, data }: { source: FacultySource; data: AssessmentRecord }) {
  const { academic_offering_id: offeringId, assessment_id: assessmentId } = data
  const [open, setOpen] = useState<'details' | 'remove' | null>(null)
  const details = useMarksChange({
    source,
    offeringId,
    send: (values: AssessmentDetails) =>
      changeAssessment(source.token, offeringId, assessmentId, { ...values, version: data.version }),
    saved: 'Details saved',
    failed: 'The details were not saved',
    staysOpen: true,
  })
  const removal = useMarksChange({
    source,
    offeringId,
    send: (version: number) => removeAssessment(source.token, offeringId, assessmentId, version),
    saved: `${data.name} removed`,
    failed: `${data.name} was not removed`,
    onSaved: () => dropEntries(source.scope, assessmentId),
  })
  const close = () => {
    details.clearError()
    removal.clearError()
    setOpen(null)
  }
  const highest = Math.max(0, ...data.students.map(({ mark }) => (typeof mark === 'number' ? mark : 0)))
  return (
    <SectionCard title="Details" headingId="assessment-details">
      {open === 'details' ? (
        <DetailsForm
          days={data}
          item={data}
          highest={highest}
          submit="Save details"
          isSending={details.isSending}
          error={details.error?.message ?? null}
          onSubmit={(values) => details.send(values, close)}
          onCancel={close}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose text-sm text-muted">
            Change the name, day, maximum or pass mark, or remove it if it was added by mistake.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setOpen('details')} className={BUTTON_CLASS}>
              Change details
            </button>
            <button type="button" onClick={() => setOpen('remove')} className={DANGER_BUTTON_CLASS}>
              Remove
            </button>
          </div>
        </div>
      )}
      {open === 'remove' ? (
        <ConfirmDialog
          title={`Remove ${data.name}?`}
          confirm="Remove"
          sending="Removing…"
          cancel="Keep it"
          isDanger
          isSending={removal.isSending}
          error={removal.error?.message ?? null}
          onConfirm={() => removal.send(data.version, () => navigateTo(classMarksPath(offeringId), { replace: true }))}
          onClose={close}
        >
          {data.published_at
            ? 'Students stop seeing it, and it no longer counts in their total. '
            : 'The marks entered for it are taken away with it. '}
          Its record is kept, but it cannot be brought back here.
        </ConfirmDialog>
      ) : null}
    </SectionCard>
  )
}
