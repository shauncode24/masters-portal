import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Panel, SettingRow } from '../../components/layout'
import { Button } from '../../components/ui'
import { api, call } from '../../lib/api'
import { useCopilotSettings, useCopilotStatus } from '../../lib/copilot'
import { Switches } from '../copilot/Sharing'

export function AiSection() {
  const status = useCopilotStatus()
  const save = useCopilotSettings()
  const queries = useQueryClient()
  const ai = status.data
  if (!ai) return null

  async function deleteChats() {
    if (!window.confirm('Delete every Copilot chat? This cannot be undone.')) return
    await call(api.DELETE('/api/copilot/conversations'))
    await queries.invalidateQueries({ queryKey: ['copilot'] })
  }

  return (
    <Panel title="AI Copilot" note="What the AI may see. Uploaded files are never sent.">
      <p className="text-xs">
        <Link to="/privacy#ai" className="font-medium text-accent">What is sent</Link>
      </p>
      <div className="divide-y divide-border">
        {ai.allowed ? (
          <SettingRow title="AI answers" note={ai.consented ? 'On. Turning it off stops all sending.' : 'Off.'}>
            {ai.consented ? (
              <Button variant="secondary" size="sm" onClick={() => save.mutate({ enabled: false })}>
                Turn off
              </Button>
            ) : (
              <Link to="/copilot" className="text-compact font-medium text-accent">Read what is sent and turn on</Link>
            )}
          </SettingRow>
        ) : (
          <SettingRow title="AI answers" note="Not switched on for this account." />
        )}
        <SettingRow title="Chats" note="Kept until you delete them. They are part of your data export.">
          <Button variant="dangerOutline" size="sm" onClick={() => void deleteChats()}>
            Delete all chats
          </Button>
        </SettingRow>
      </div>
      {ai.allowed && ai.consented && <Switches status={ai} />}
    </Panel>
  )
}
