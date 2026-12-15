import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { AuthLayout, linkClass } from '../../components/AuthLayout'
import { DeleteAccount } from '../../components/DeleteAccount'
import { Button, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { PRIVACY_POLICY_VERSION } from '../../lib/config'
import { meKey } from '../../lib/me'
import { supabase } from '../../lib/supabase'

export function Consent({ email }: { email: string }) {
  const queries = useQueryClient()
  const accept = useMutation({
    mutationFn: () =>
      call(api.POST('/api/me/consent', { body: { version: PRIVACY_POLICY_VERSION } })),
    onSuccess: (me) => queries.setQueryData(meKey, me),
  })

  return (
    <AuthLayout title="Before you start">
      <p className="text-sm">
        Please read the{' '}
        <Link to="/privacy" target="_blank" className={linkClass}>
          privacy policy
        </Link>
        . It explains what is stored and who can reach it.
      </p>
      {accept.error && <Notice tone="danger">{accept.error.message}</Notice>}
      <Button busy={accept.isPending} onClick={() => accept.mutate()}>
        I accept the privacy policy
      </Button>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
          Sign out
        </Button>
        <DeleteAccount email={email} />
      </div>
    </AuthLayout>
  )
}
