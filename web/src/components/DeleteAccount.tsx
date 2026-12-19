import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { api, call } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Button, Field, Notice } from './ui'

export function DeleteAccount({ email }: { email: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [typed, setTyped] = useState('')
  const remove = useMutation({
    mutationFn: () =>
      call(api.DELETE('/api/settings/account', { body: { confirm_email: typed } })),
    onSuccess: () => supabase.auth.signOut({ scope: 'local' }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    remove.mutate()
  }

  return (
    <>
      <Button variant="dangerOutline" size="sm" onClick={() => dialog.current?.showModal()}>
        Delete account
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        onClose={() => {
          setTyped('')
          remove.reset()
        }}
        className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-lg border border-border bg-surface p-6 text-text backdrop:bg-overlay"
      >
        <form onSubmit={submit} className="space-y-4">
          <h2 id="delete-title" className="text-xl font-semibold">
            Delete your account?
          </h2>
          <p className="text-sm">
            This permanently removes your account, profile, uploaded files, preferences, activity history and
            exports. It cannot be undone.
          </p>
          <Field
            label={`Type ${email} to confirm`}
            type="email"
            autoComplete="off"
            required
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              busy={remove.isPending}
              disabled={typed.trim().toLowerCase() !== email.toLowerCase()}
            >
              Delete everything
            </Button>
          </div>
        </form>
      </dialog>
    </>
  )
}
