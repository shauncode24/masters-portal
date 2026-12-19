// What may be shared, and turning the AI on. Used by the Copilot page and Settings.
import { Checkbox } from '../../components/form'
import { Panel } from '../../components/layout'
import { Button, Notice } from '../../components/ui'
import { NEVER_SENT, SWITCHES, useCopilotSettings, type CopilotStatus } from '../../lib/copilot'

export function Switches({ status }: { status: CopilotStatus }) {
  const save = useCopilotSettings()
  return (
    <div>
      {SWITCHES.map((s) => (
        <div key={s.key}>
          <Checkbox
            label={s.label}
            checked={status.switches[s.key] ?? false}
            onChange={(checked) => save.mutate({ [s.key]: checked })}
          />
          <p className="-mt-2 pl-7 text-xs text-text-muted">{s.note}</p>
        </div>
      ))}
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
    </div>
  )
}

export function Consent({ status }: { status: CopilotStatus }) {
  const save = useCopilotSettings()
  return (
    <Panel title="Turn on the AI" note="Free plan of Groq. Off until you turn it on.">
      <p>
        To answer a question, the app sends your question, your university and programme names, deadlines, stages,
        checklist and task titles to Groq, in the United States. {NEVER_SENT}
      </p>
      <p className="text-text-muted">These are also sent only if you tick them:</p>
      <Switches status={status} />
      <p className="text-xs text-text-muted">
        Groq does not train on what it receives. Filters cannot catch everything, so do not type ID numbers or private
        details.
      </p>
      <Button busy={save.isPending} onClick={() => save.mutate({ enabled: true })}>Turn on</Button>
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
    </Panel>
  )
}
