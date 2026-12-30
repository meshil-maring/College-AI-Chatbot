import { CLASSES_PATH, resolveClassRoute } from '../classes/classRoutes.ts'
import { MY_TIMETABLE_PATH, resolveTimetableRoute, TIMETABLES_PATH } from '../timetables/timetableRoutes.ts'
import type { FacultyView } from './facultyNavigation.ts'

export const FACULTY_PATHS: Readonly<Record<FacultyView, string>> = {
  dashboard: '/faculty/dashboard',
  profile: '/faculty/profile',
  classes: CLASSES_PATH,
  'my-timetable': MY_TIMETABLE_PATH,
  notices: '/faculty/notices',
  resources: '/faculty/resources',
  transfers: '/faculty/transfers',
  'transfer-new': '/faculty/transfers/new',
  teaching: '/faculty/teaching',
  timetables: TIMETABLES_PATH,
  assistant: '/faculty/assistant',
}
export function resolveFacultyRoute(pathname: string): { view: FacultyView } | null {
  const path = pathname.replace(/\/+$/, '')
  if (path === '/faculty') return { view: 'dashboard' }
  if (resolveClassRoute(path)) return { view: 'classes' }
  if (resolveTimetableRoute(path)) return { view: 'timetables' }
  const view = (Object.keys(FACULTY_PATHS) as FacultyView[]).find((key) => FACULTY_PATHS[key] === path)
  return view ? { view } : null
}
