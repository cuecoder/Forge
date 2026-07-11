import { useParams } from 'react-router-dom'
import { IconRobot } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function AgentBuilderPage() {
  const { agentId } = useParams<{ agentId: string }>()
  const isEdit = Boolean(agentId)

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title={isEdit ? 'Edit agent' : 'New agent'}
        description="Configure the prompt, knowledge and tools for this agent."
      />
      <EmptyState
        icon={<IconRobot size={28} />}
        title="Agent builder"
        description="The configuration form for this agent will live here."
      />
    </div>
  )
}
