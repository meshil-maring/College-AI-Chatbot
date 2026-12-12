import { describe, expect, it } from 'vitest'
import { describeSection, sectionLabel } from '../transferLabels.ts'
import { sectionFixture } from './transferFixture.ts'

describe('section names', () => {
  it.each([
    ['A', 'Section A'],
    ['Section A', 'Section A'],
    [' SECTION B ', 'SECTION B'],
    ['Sectional group', 'Section Sectional group'],
  ])('says "Section" once for "%s"', (name, label) => {
    expect(sectionLabel(name)).toBe(label)
  })

  it('describes a section the same way however it was named', () => {
    const description = 'B.Tech CSE · Section A (2024 batch, Semester 3)'
    expect(describeSection(sectionFixture({ section_name: 'A' }))).toBe(description)
    expect(describeSection(sectionFixture({ section_name: 'Section A' }))).toBe(description)
    expect(describeSection(null)).toBe('Section unavailable')
  })
})
