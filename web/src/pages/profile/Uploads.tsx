import { Link } from 'react-router'
import { headButton, PageHead, Pill, Table } from '../../components/layout'
import type { Profile } from '../../lib/profile'
import { sectionOf } from './slots'

export function Uploads({ profile }: { profile: Profile }) {
  const rows = profile.uploads.map((upload) => {
    const files = profile.documents.filter((d) => d.slot === upload.slot && !d.superseded)
    const expired = profile.tests.some((t) => upload.slot === `test:${t.id}` && t.expired)
    return {
      key: upload.slot,
      cells: [
        <Link
          to={`/profile/${sectionOf(upload.slot)}`}
          className="inline-flex min-h-11 items-center text-accent"
        >
          {upload.label}
        </Link>,
        <span className="break-all">
          {files.length > 1 ? `${files.length} files` : (files[0]?.filename ?? '—')}
        </span>,
        !upload.uploaded ? (
          <Pill tone="danger">Missing</Pill>
        ) : expired ? (
          <Pill tone="danger">Expired</Pill>
        ) : (
          <Pill tone="success">Uploaded</Pill>
        ),
      ],
    }
  })

  return (
    <div className="space-y-5">
      <PageHead
        eyebrow="Your master record."
        title="Upload overview"
        note="What is in and what is missing."
      >
        <Link to="/profile" className={headButton('outline')}>
          My Profile
        </Link>
      </PageHead>
      <Table columns={['Group', 'File', 'State']} rows={rows} empty="Nothing to upload yet." />
      {profile.documents.some((d) => d.slot === 'other') && (
        <Link to="/profile/other" className={headButton('outline')}>
          Other files
        </Link>
      )}
    </div>
  )
}
