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
} from './OtherSections'
import { PersonalSection } from './PersonalSection'
import { SchoolSection } from './SchoolSection'
import { SyllabusSection } from './SyllabusSection'
import { TestsSection } from './TestsSection'

export const SECTIONS: Record<string, (profile: Profile) => ReactNode> = {
  personal: (profile) => <PersonalSection profile={profile} />,
  school10: (profile) => <SchoolSection key="school10" profile={profile} level="school10" />,
  school12: (profile) => <SchoolSection key="school12" profile={profile} level="school12" />,
  bachelor: (profile) => <BachelorSection profile={profile} />,
  syllabus: (profile) => <SyllabusSection profile={profile} />,
  tests: (profile) => <TestsSection profile={profile} />,
  aps: (profile) => <ApsSection profile={profile} />,
  sop: (profile) => <LettersSection key="sop" profile={profile} kind="sop" />,
  lor: (profile) => <LettersSection key="lor" profile={profile} kind="lor" />,
  experience: (profile) => (
    <ExperienceSection key="experience" profile={profile} kind="experience" />
  ),
  projects: (profile) => <ExperienceSection key="projects" profile={profile} kind="project" />,
  preferences: () => <PreferencesSection />,
  // Not a step of the guided setup; linked from the overview when it has something.
  other: (profile) => <OtherFilesSection profile={profile} />,
}

/** The API has one "SOP and LOR" section; the app shows a tab for each. */
export function profileTabs(profile: Profile): Profile['sections'] {
  const has = (slot: string) => profile.documents.some((d) => d.slot === slot && !d.superseded)
  return profile.sections.flatMap((section) =>
    section.key === 'letters'
      ? [
          { key: 'sop', label: 'Statement of purpose', status: has('sop') ? 'complete' : 'empty' },
          { key: 'lor', label: 'Recommendation letters', status: has('lor') ? 'complete' : 'empty' },
        ]
      : [section],
  ) as Profile['sections']
}

/** Old links and saved setup steps still say "letters". */
export const tabKey = (key: string) => (key === 'letters' ? 'sop' : key)
