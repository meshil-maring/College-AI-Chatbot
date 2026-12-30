import { hasPermission } from '../../auth/access/permissions.ts'
import { hasResourceNavigation } from '../../learning-resources/data/resourceIdentity.ts'

export type FacultyView =
  | 'dashboard'
  | 'profile'
  | 'classes'
  | 'my-timetable'
  | 'notices'
  | 'resources'
  | 'transfers'
  | 'transfer-new'
  | 'teaching'
  | 'timetables'
  | 'assistant'
export interface FacultyNavItem {
  readonly key: FacultyView
  readonly label: string
}
export const FACULTY_NAV_ITEMS: readonly FacultyNavItem[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'profile', label: 'Profile' },
  { key: 'classes', label: 'My Classes' },
  { key: 'my-timetable', label: 'My Timetable' },
  { key: 'notices', label: 'Notices' },
  { key: 'resources', label: 'Learning Resources' },
  { key: 'transfers', label: 'Transfer Approvals' },
  { key: 'transfer-new', label: 'New Transfer' },
  { key: 'teaching', label: 'Teaching' },
  { key: 'timetables', label: 'Timetables' },
  { key: 'assistant', label: 'AI Assistant' },
]
/** The grant each remaining view needs; resources and Head of Department views have their own rules. */
const VIEW_PERMISSION: Partial<Record<FacultyView, string>> = {
  classes: 'students.read',
  'my-timetable': 'students.read',
  notices: 'notices.read',
  assistant: 'ai.chat',
}
/** Transfer approvals, teaching assignments and making timetables. */
const HOD_VIEWS: readonly FacultyView[] = ['transfers', 'transfer-new', 'teaching', 'timetables']
/**
 * HOD is an appointment, not a permission grant, so these views appear only when
 * the server reports that this faculty member may review transfers, which means
 * they currently head a department.
 */
export function buildFacultyNavigation(
  role: string | null,
  permissions?: readonly string[],
  canReviewTransfers = false,
): readonly FacultyNavItem[] {
  if (role !== 'faculty') return []
  const hodOnly = (key: FacultyView) => HOD_VIEWS.includes(key)
  const items = FACULTY_NAV_ITEMS.filter((item) => !hodOnly(item.key) || canReviewTransfers)
  if (permissions === undefined) return items
  return items.filter(
    (item) =>
      hodOnly(item.key) ||
      (item.key === 'resources'
        ? hasResourceNavigation(role, permissions)
        : hasPermission(permissions, VIEW_PERMISSION[item.key] ?? 'profile.own.read')),
  )
}
export const FACULTY_VIEW_HEADINGS: Record<FacultyView, string> = {
  dashboard: 'Dashboard',
  profile: 'Profile',
  classes: 'My Classes',
  'my-timetable': 'My Timetable',
  notices: 'Notices',
  resources: 'Learning Resources',
  transfers: 'Transfer Approvals',
  'transfer-new': 'New Transfer',
  teaching: 'Teaching',
  timetables: 'Timetables',
  assistant: 'AI Assistant',
}
