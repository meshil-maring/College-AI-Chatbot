import { hasPermission } from '../../auth/access/permissions.ts'

export type StudentView =
  | 'dashboard'
  | 'profile'
  | 'registration'
  | 'timetable'
  | 'attendance'
  | 'marks'
  | 'notices'
  | 'resources'
  | 'assistant'
  | 'transfer-requests'
  | 'notifications'

export interface StudentNavItem {
  readonly key: StudentView
  readonly label: string
}

export const STUDENT_NAV_ITEMS: readonly StudentNavItem[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'profile', label: 'Profile' },
  { key: 'registration', label: 'Semester Registration' },
  { key: 'timetable', label: 'My Timetable' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'marks', label: 'My Marks' },
  { key: 'transfer-requests', label: 'Transfer Requests' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'notices', label: 'Notices' },
  { key: 'resources', label: 'Learning Resources' },
  { key: 'assistant', label: 'AI Assistant' },
] as const

const PERMISSIONS: Record<StudentView, string> = {
  dashboard: 'profile.own.read',
  profile: 'profile.own.read',
  registration: 'registration.own.read',
  // A student's classes, attendance and marks belong to the subjects they registered for.
  timetable: 'registration.own.read',
  attendance: 'registration.own.read',
  marks: 'registration.own.read',
  notices: 'notices.read',
  resources: 'documents.read',
  assistant: 'ai.chat',
  'transfer-requests': 'transfers.read',
  notifications: 'notifications.own.read',
}

const STUDENT_ONLY: readonly StudentView[] = [
  'dashboard',
  'registration',
  'timetable',
  'attendance',
  'marks',
  'transfer-requests',
  'notifications',
]

export function buildStudentNavigation(
  role: string | null,
  permissions?: readonly string[],
): readonly StudentNavItem[] {
  if (!['student', 'staff', 'faculty'].includes(role ?? '')) return []
  return STUDENT_NAV_ITEMS.filter(
    (item) =>
      (!STUDENT_ONLY.includes(item.key) || role === 'student') &&
      (permissions === undefined || hasPermission(permissions, PERMISSIONS[item.key])),
  )
}

export const STUDENT_VIEW_HEADINGS: Record<StudentView, string> = {
  dashboard: 'Dashboard',
  profile: 'Profile',
  registration: 'Semester Registration',
  timetable: 'My Timetable',
  attendance: 'Attendance',
  marks: 'My Marks',
  notices: 'Notices',
  resources: 'Learning Resources',
  assistant: 'AI Assistant',
  'transfer-requests': 'Transfer Requests',
  notifications: 'Notifications',
}
