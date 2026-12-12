import { CLASSES_PATH, resolveClassRoute } from '../classes/classRoutes.ts'
import type { FacultyView } from './facultyNavigation.ts'

export const FACULTY_PATHS: Readonly<Record<FacultyView, string>> = {
  profile: '/faculty/profile',
  classes: CLASSES_PATH,
  notices: '/faculty/notices',
  resources: '/faculty/resources',
  transfers: '/faculty/transfers',
  'transfer-new': '/faculty/transfers/new',
  teaching: '/faculty/teaching',
  assistant: '/faculty/assistant',
}
export function resolveFacultyRoute(pathname: string): { view: FacultyView } | null {
  const path = pathname.replace(/\/+$/, '')
  if (path === '/faculty') return { view: 'profile' }
  if (resolveClassRoute(path)) return { view: 'classes' }
  const view = (Object.keys(FACULTY_PATHS) as FacultyView[]).find((key) => FACULTY_PATHS[key] === path)
  return view ? { view } : null
}
