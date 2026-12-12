import type { MemberProfileView } from '../admin/memberProfiles.ts'
import type { ClassSectionLabel } from './myClasses.ts'

/** One current appointment: a department, a class section or a subject. */
export interface OwnResponsibility {
  responsibility: 'head_of_department' | 'class_in_charge' | 'subject_coordinator'
  target_code: string
  target_name: string
  /** Class In-Charge only. */
  section: ClassSectionLabel | null
  starts_on: string
  planned_end_on: string | null
}

/** The signed-in member's employee profile, with their name, email and appointments. */
export interface OwnMemberProfile extends MemberProfileView {
  institution_id: string
  /** Empty when the account has no name yet. */
  name: string
  email: string | null
  /** Null until the database update that reads them has been applied. */
  responsibilities: OwnResponsibility[] | null
}
