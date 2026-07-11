import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ConnectorTemplate } from '@forge/contracts'
import { connectorsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Button } from '@/ui/components/Button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from '@/ui/components/Dialog'
import { Input } from '@/ui/components/Input'
import { useToast } from '@/ui/components/Toast'
import { extractTemplateParams } from './lib'

interface InstantiateConnectorDialogProps {
  /** The template being instantiated; the dialog is open while non-null. */
  template: ConnectorTemplate | null
  onOpenChange: (open: boolean) => void
}

export function InstantiateConnectorDialog({
  template,
  onOpenChange,
}: InstantiateConnectorDialogProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [name, setName] = useState('')
  const [secrets, setSecrets] = useState<Record<string, string>>({})
  const [params, setParams] = useState<Record<string, string>>({})

  useEffect(() => {
    setName(template?.name ?? '')
    setSecrets({})
    setParams({})
  }, [template])

  const paramKeys = useMemo(
    () => (template ? extractTemplateParams(template.tool) : []),
    [template]
  )

  const instantiate = useMutation({
    mutationFn: (selected: ConnectorTemplate) =>
      connectorsApi.instantiate(selected.slug, {
        name: name.trim(),
        secrets: Object.fromEntries(
          selected.requiredSecrets.map((secret) => [
            secret.key,
            (secrets[secret.key] ?? '').trim(),
          ])
        ),
        params: paramKeys.length > 0 ? params : undefined,
      }),
    onSuccess: (tool) => {
      void queryClient.invalidateQueries({ queryKey: qk.tools.root })
      toast(`${tool.displayName} added to your tools`, 'success')
      onOpenChange(false)
      navigate(`/tools/${tool.id}/edit`)
    },
  })

  const canCreate =
    template !== null &&
    name.trim() !== '' &&
    template.requiredSecrets.every(
      (secret) => (secrets[secret.key] ?? '').trim() !== ''
    ) &&
    paramKeys.every((key) => (params[key] ?? '').trim() !== '')

  return (
    <Dialog open={template !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {template && (
          <>
            <DialogHeader title={`Add ${template.name}`} description={template.description} />
            <div className="flex flex-col gap-4 pt-5">
              <Input
                label="Tool name"
                id="connector-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="off"
              />
              {template.requiredSecrets.map((secret) => (
                <div key={secret.key} className="flex flex-col gap-1">
                  <Input
                    label={secret.label}
                    id={`connector-secret-${secret.key}`}
                    type="password"
                    autoComplete="new-password"
                    value={secrets[secret.key] ?? ''}
                    onChange={(event) =>
                      setSecrets((prev) => ({ ...prev, [secret.key]: event.target.value }))
                    }
                  />
                  <p className="text-xs text-fg-tertiary">
                    {secret.help ?? 'Stored encrypted and never shown again.'}
                  </p>
                </div>
              ))}
              {paramKeys.length > 0 && (
                <div className="flex flex-col gap-3">
                  <p className="text-sm font-medium text-fg-primary">Parameters</p>
                  {paramKeys.map((key) => (
                    <Input
                      key={key}
                      label={key}
                      id={`connector-param-${key}`}
                      className="font-mono text-sm"
                      value={params[key] ?? ''}
                      onChange={(event) =>
                        setParams((prev) => ({ ...prev, [key]: event.target.value }))
                      }
                    />
                  ))}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={instantiate.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="brand"
                loading={instantiate.isPending}
                disabled={!canCreate}
                onClick={() => instantiate.mutate(template)}
              >
                Create tool
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
