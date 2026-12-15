// The profile sections in onboarding order. Keys match the API's section list.
import type { ReactNode } from 'react'
import type { Profile } from '../../lib/profile'
import { BachelorSection } from './BachelorSection'
import { ExperienceSection } from './ExperienceSection'
import {
  ApsSection,
  LettersSection,
  OtherFilesSection,
  PreferencesSection,
  SyllabusSection,
} from './OtherSections'
import { PersonalSection } from './PersonalSection'
import { SchoolSection } from './SchoolSection'
import { TestsSection } from './TestsSection'

export const SECTIONS: Record<string, (profile: Profile) => ReactNode> = {
  personal: (profile) => <PersonalSection profile={profile} />,
  school10: (profile) => <SchoolSection key="school10" profile={profile} level="school10" />,
  school12: (profile) => <SchoolSection key="school12" profile={profile} level="school12" />,
  bachelor: (profile) => <BachelorSection profile={profile} />,
  syllabus: (profile) => <SyllabusSection profile={profile} />,
  tests: (profile) => <TestsSection profile={profile} />,
  aps: (profile) => <ApsSection profile={profile} />,
  letters: (profile) => <LettersSection profile={profile} />,
  experience: (profile) => (
    <ExperienceSection key="experience" profile={profile} kind="experience" />
  ),
  projects: (profile) => <ExperienceSection key="projects" profile={profile} kind="project" />,
  preferences: () => <PreferencesSection />,
  // Not a step of the guided setup; linked from the overview when it has something.
  other: (profile) => <OtherFilesSection profile={profile} />,
}

/** Which section an upload belongs to. */
export function sectionOf(slot: string) {
  const kind = slot.split(':')[0]
  const other: Record<string, string> = {
    semester: 'bachelor',
    test: 'tests',
    sop: 'letters',
    lor: 'letters',
    passport: 'personal',
  }
  return other[kind] ?? kind
}
