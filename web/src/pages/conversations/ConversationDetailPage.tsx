import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconArrowLeft,
  IconMessage,
  IconMessageOff,
  IconMessages,
} from '@tabler/icons-react'
import { agentsApi, conversationsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { useCan } from '@/auth/roles'
import {
  SourceBadge,
} from '@/features/conversations/ConversationsTable'
import {
  TranscriptSkeleton,
  TranscriptViewer,
} from '@/features/conversations/TranscriptViewer'
import { formatDate, formatRelativeTime } from '@/lib/format'
import { Button } from '@/ui/components/Button'
import { Card } from '@/ui/components/Card'
import { ConfirmDialog } from '@/ui/components/Dialog'
import { EmptyState } from '@/ui/components/EmptyState'
import { Skeleton } from '@/ui/components/Skeleton'
import { useToast } from '@/ui/components/Toast'

export function ConversationDetailPage() {
  const { conversationId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const canDelete = useCan('conversations.delete')
  const [confirmOpen, setConfirmOpen] = useState(false)

  const detailQuery = useQuery({
    queryKey: qk.conversations.detail(conversationId),
    queryFn: () => conversationsApi.get(conversationId),
    enabled: conversationId !== '',
    // Failures render as the not-found state below instead of a toast.
    meta: { silentError: true },
  })
  const conversation = detailQuery.data

  const messagesQuery = useQuery({
    queryKey: qk.conversations.messages(conversationId),
    queryFn: () => conversationsApi.messages(conversationId),
    enabled: conversationId !== '',
    meta: { silentError: true },
  })

  // The list payload denormalizes agentName; the detail payload may not, so
  // fall back to fetching the agent itself.
  const agentQuery = useQuery({
    queryKey: qk.agents.detail(conversation?.agentId ?? ''),
    queryFn: () => agentsApi.get(conversation?.agentId ?? ''),
    enabled: conversation !== undefined && conversation.agentName === undefined,
    meta: { silentError: true },
  })
  const agentName = conversation?.agentName ?? agentQuery.data?.name

  const deleteMutation = useMutation({
    mutationFn: () => conversationsApi.remove(conversationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.conversations.root })
      toast('Conversation deleted', 'success')
      navigate('/conversations')
    },
  })

  const backButton = (
    <div>
      <Button variant="ghost" size="sm" onClick={() => navigate('/conversations')}>
        <IconArrowLeft size={14} />
        Back to conversations
      </Button>
    </div>
  )

  if (detailQuery.isError) {
    return (
      <div className="flex flex-col gap-6 px-6 py-6">
        {backButton}
        <EmptyState
          icon={<IconMessage size={28} />}
          title="Conversation not found"
          description="It may have been deleted, or the link is wrong."
          action={{
            label: 'View all conversations',
            onClick: () => navigate('/conversations'),
          }}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      {backButton}

      {conversation ? (
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-medium text-fg-secondary">
              {agentName ?? '—'}
            </p>
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-xl font-semibold text-fg-primary">
                {conversation.title || 'Untitled conversation'}
              </h1>
              <SourceBadge source={conversation.source} />
            </div>
            <p className="text-xs text-fg-tertiary">
              Started {formatDate(conversation.createdAt)}
              {conversation.lastMessageAt &&
                ` · Last activity ${formatRelativeTime(conversation.lastMessageAt)}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {canDelete && (
              <Button
                variant="ghost"
                className="text-danger hover:text-danger"
                onClick={() => setConfirmOpen(true)}
              >
                Delete
              </Button>
            )}
            {conversation.source === 'admin' && (
              <Button
                variant="primary"
                onClick={() =>
                  navigate(`/agent/${conversation.agentId}/c/${conversation.id}`)
                }
              >
                <IconMessages size={16} />
                Continue in chat
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-3 w-56" />
        </div>
      )}

      <Card className="p-6 hover:border-border-card hover:shadow-card">
        {messagesQuery.isPending || detailQuery.isPending ? (
          <TranscriptSkeleton />
        ) : messagesQuery.isError ? (
          <EmptyState
            icon={<IconMessageOff size={28} />}
            title="Could not load messages"
            description="Something went wrong while loading this transcript. Try again shortly."
          />
        ) : (
          <TranscriptViewer messages={messagesQuery.data ?? []} />
        )}
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete conversation"
        description={`This permanently deletes "${
          conversation?.title || 'Untitled conversation'
        }" and its full transcript. This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  )
}
