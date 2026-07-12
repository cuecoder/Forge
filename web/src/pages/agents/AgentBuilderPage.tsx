import { IconRobot } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { agentsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { AgentForm } from '@/features/agents/AgentForm'
import { EmptyState } from '@/ui/components/EmptyState'
import { PageHeader } from '@/ui/components/PageHeader'
import { Skeleton } from '@/ui/components/Skeleton'

export function AgentBuilderPage() {
  const { agentId } = useParams<{ agentId: string }>()
  const navigate = useNavigate()
  const isEdit = Boolean(agentId)

  const agentQuery = useQuery({
    queryKey: qk.agents.detail(agentId ?? ''),
    queryFn: () => agentsApi.get(agentId ?? ''),
    enabled: isEdit,
  })

  if (isEdit && agentQuery.isPending) {
    return (
      <div className="flex flex-col gap-6 px-6 py-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-full max-w-[720px]" />
        <Skeleton className="h-40 w-full max-w-[720px]" />
        <Skeleton className="h-64 w-full max-w-[720px]" />
      </div>
    )
  }

  if (isEdit && agentQuery.isError) {
    return (
      <div className="px-6 py-6">
        <EmptyState
          icon={<IconRobot size={28} />}
          title="Could not load agent"
          description="The agent may have been deleted, or something went wrong fetching it."
          action={{ label: 'Back to agents', onClick: () => navigate('/agents') }}
        />
      </div>
    )
  }

  const agent = agentQuery.data

  return (
    <div className="flex min-h-full flex-col">
      <div className="px-6 pb-6 pt-6">
        <PageHeader
          title={isEdit ? 'Edit agent' : 'New agent'}
          description={
            agent
              ? `Update the configuration for ${agent.name}.`
              : 'Configure the prompt, knowledge and tools for this agent.'
          }
        />
      </div>
      <AgentForm key={agent?.id ?? 'new'} agent={agent} />
    </div>
  )
}
