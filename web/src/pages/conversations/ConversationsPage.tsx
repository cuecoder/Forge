import { IconMessages } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ConversationsPage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Conversations"
        description="Every conversation across your agents, admin and widget."
      />
      <EmptyState
        icon={<IconMessages size={28} />}
        title="No conversations yet"
        description="Conversations will appear here once people start talking to your agents."
      />
    </div>
  )
}
