import type { OwnMemberProfile } from '../../../types/faculty/ownProfile.ts'
import type { StudentNotice } from '../../../types/student.ts'
import { TENANT } from '../classes/__tests__/fixtures.ts'

export function ownProfile(changes: Partial<OwnMemberProfile> = {}): OwnMemberProfile {
  return {
    institution_id: TENANT,
    user_id: 'private-user-id',
    role: 'faculty',
    name: 'Tina Teacher',
    email: 'tina@college.test',
    common: {
      employee_id: 'EMP-7',
      phone: '+91 98765 43210',
      designation: 'Assistant Professor',
      joining_date: '2021-07-01',
    },
    faculty: {
      employment_type: 'permanent',
      employment_start_date: '2021-07-01',
      contract_end_date: null,
      qualification: 'M.Tech',
      specialization: 'Machine learning',
      experience_years: 6.5,
    },
    staff: null,
    employment_status: 'active',
    primary_department: { department_id: 'private-department-id', code: 'CSE', name: 'Computer Science' },
    additional_departments: [],
    responsibilities: [],
    ...changes,
  }
}

export function notice(title: string, changes: Partial<StudentNotice> = {}): StudentNotice {
  return {
    notice_id: `notice-${title}`,
    title,
    content: `${title} details.`,
    category: 'general',
    priority: 'normal',
    is_pinned: false,
    published_at: '2026-12-10T09:00:00Z',
    expires_at: null,
    ...changes,
  }
}

export const noticeList = (...items: StudentNotice[]) => ({ items, total: items.length })
