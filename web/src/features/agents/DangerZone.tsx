import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { agentsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Button } from '@/ui/components/Button'
import { Card } from '@/ui/components/Card'
import { ConfirmDialog } from '@/ui/components/Dialog'
import { useToast } from '@/ui/components/Toast'
import { TokenDialog } from './EmbedTab'
import type { Agent } from '@forge/contracts'
import type { ReactNode } from 'react'

interface DangerRowProps {
  title: string
  description: string
  action: ReactNode
}

function DangerRow({ title, description, action }: DangerRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-base font-medium text-fg-primary">{title}</p>
        <p className="text-sm text-fg-secondary">{description}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}

type PendingAction = 'rotate' | 'revoke' | 'delete' | null

interface DangerZoneProps {
  agent: Agent
  /** Clears or replaces the session-held full token when it changes. */
  onFullToken: (token: string | null) => void
}

export function DangerZone({ agent, onFullToken }: DangerZoneProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [pending, setPending] = useState<PendingAction>(null)
  const [rotatedToken, setRotatedToken] = useState<string | null>(null)
  const isPublished = agent.publicTokenPrefix !== null

  const rotateMutation = useMutation({
    mutationFn: () => agentsApi.rotateToken(agent.id),
    onSuccess: (res) => {
      setPending(null)
      onFullToken(res.publicToken)
      setRotatedToken(res.publicToken)
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
      toast('Public token rotated', 'success')
    },
  })

  const revokeMutation = useMutation({
    mutationFn: () => agentsApi.unpublish(agent.id),
    onSuccess: () => {
      setPending(null)
      onFullToken(null)
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
      toast('Publication revoked', 'success')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => agentsApi.remove(agent.id),
    onSuccess: () => {
      setPending(null)
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
      toast('Agent deleted', 'success')
      navigate('/agents')
    },
  })

  return (
    <>
      <Card className="max-w-[720px] p-0">
        <div className="divide-y divide-border">
          {isPublished && (
            <DangerRow
              title="Rotate public token"
              description="Generates a new token and invalidates the current one. Embedded widgets stop working until updated."
              action={
                <Button type="button" variant="ghost" onClick={() => setPending('rotate')}>
                  Rotate token
                </Button>
              }
            />
          )}
          {isPublished && (
            <DangerRow
              title="Revoke publication"
              description="Unpublishes the agent. The public token and any embedded widgets stop working immediately."
              action={
                <Button type="button" variant="ghost" onClick={() => setPending('revoke')}>
                  Revoke
                </Button>
              }
            />
          )}
          <DangerRow
            title="Delete agent"
            description="Permanently deletes this agent, its configuration and widget settings. This cannot be undone."
            action={
              <Button type="button" variant="danger" onClick={() => setPending('delete')}>
                Delete agent
              </Button>
            }
          />
        </div>
      </Card>

      <ConfirmDialog
        open={pending === 'rotate'}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title="Rotate public token"
        description="The current token stops working immediately. The new token is shown once after rotating."
        confirmLabel="Rotate token"
        onConfirm={() => rotateMutation.mutate()}
        loading={rotateMutation.isPending}
      />

      <ConfirmDialog
        open={pending === 'revoke'}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title="Revoke publication"
        description="The widget stops working on every site that embeds it. You can publish again later, which issues a new token."
        confirmLabel="Revoke"
        variant="danger"
        onConfirm={() => revokeMutation.mutate()}
        loading={revokeMutation.isPending}
      />

      <ConfirmDialog
        open={pending === 'delete'}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title="Delete agent"
        description="This permanently deletes the agent and everything attached to it."
        confirmLabel="Delete agent"
        variant="danger"
        requireText={agent.name}
        onConfirm={() => deleteMutation.mutate()}
        loading={deleteMutation.isPending}
      />

      <TokenDialog
        open={rotatedToken !== null}
        onOpenChange={(open) => {
          if (!open) setRotatedToken(null)
        }}
        token={rotatedToken ?? ''}
        title="Token rotated"
      />
    </>
  )
}
