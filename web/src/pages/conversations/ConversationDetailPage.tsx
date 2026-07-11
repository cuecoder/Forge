import { IconMessage } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ConversationDetailPage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Conversation"
        description="Full transcript with tool calls and sources."
      />
      <EmptyState
        icon={<IconMessage size={28} />}
        title="Transcript"
        description="The message transcript for this conversation will live here."
      />
    </div>
  )
}
