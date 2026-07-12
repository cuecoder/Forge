import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { LlmProvider, UpdateLlmSettingsRequest } from '@forge/contracts'
import { settingsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Button } from '@/ui/components/Button'
import { Card, CardBody, CardHeader } from '@/ui/components/Card'
import { Field, Input } from '@/ui/components/Input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import { Skeleton } from '@/ui/components/Skeleton'
import { useToast } from '@/ui/components/Toast'
import {
  PROVIDER_LABELS,
  ProviderCard,
  type ProviderDraft,
} from '@/features/settings/ProviderCard'
import { SectionHeading } from '@/features/settings/SectionHeading'

interface PageDraft {
  defaultChatProvider: LlmProvider
  defaultChatModel: string
  providers: Partial<Record<LlmProvider, ProviderDraft>>
}

export function ProvidersSettingsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const settingsQuery = useQuery({ queryKey: qk.settings.llm, queryFn: settingsApi.getLlm })
  const settings = settingsQuery.data

  const [draft, setDraft] = useState<PageDraft | null>(null)

  // Re-seed the working copy whenever fresh settings arrive (initial load and
  // after a save invalidates the query). Typed-but-unsaved keys are cleared.
  useEffect(() => {
    if (!settings) return
    setDraft({
      defaultChatProvider: settings.defaultChatProvider,
      defaultChatModel: settings.defaultChatModel,
      providers: Object.fromEntries(
        settings.providers.map((provider) => [
          provider.provider,
          { enabled: provider.enabled, apiKey: '', baseUrl: provider.baseUrl ?? '' },
        ]),
      ),
    })
  }, [settings])

  const saveSettings = useMutation({
    mutationFn: (body: UpdateLlmSettingsRequest) => settingsApi.updateLlm(body),
    onSuccess: () => {
      toast('Provider settings saved', 'success')
      void queryClient.invalidateQueries({ queryKey: qk.settings.llm })
    },
  })

  function updateProviderDraft(provider: LlmProvider, patch: Partial<ProviderDraft>) {
    setDraft((current) => {
      if (!current) return current
      const existing = current.providers[provider]
      if (!existing) return current
      return {
        ...current,
        providers: { ...current.providers, [provider]: { ...existing, ...patch } },
      }
    })
  }

  function handleSave() {
    if (!settings || !draft) return
    saveSettings.mutate({
      defaultChatProvider: draft.defaultChatProvider,
      defaultChatModel: draft.defaultChatModel.trim(),
      providers: settings.providers.map((setting) => {
        const providerDraft = draft.providers[setting.provider]
        const apiKey = providerDraft?.apiKey.trim() ?? ''
        const baseUrl = providerDraft?.baseUrl.trim() ?? ''
        return {
          provider: setting.provider,
          enabled: providerDraft?.enabled ?? setting.enabled,
          ...(apiKey !== '' ? { apiKey } : {}),
          ...(baseUrl !== (setting.baseUrl ?? '') ? { baseUrl } : {}),
        }
      }),
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Providers"
        description="Connect model providers and pick the defaults agents use."
      />

      {!settings || !draft ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      ) : (
        <>
          {settings.providers.map((setting) => {
            const providerDraft = draft.providers[setting.provider]
            if (!providerDraft) return null
            return (
              <ProviderCard
                key={setting.provider}
                setting={setting}
                draft={providerDraft}
                onChange={(patch) => updateProviderDraft(setting.provider, patch)}
              />
            )
          })}

          <Card>
            <CardHeader>
              <h3 className="text-md font-semibold text-fg-primary">Defaults</h3>
            </CardHeader>
            <CardBody className="flex flex-col gap-4">
              <Field label="Default chat provider" htmlFor="default-chat-provider">
                <Select
                  value={draft.defaultChatProvider}
                  onValueChange={(value) =>
                    setDraft({ ...draft, defaultChatProvider: value as LlmProvider })
                  }
                >
                  <SelectTrigger id="default-chat-provider">
                    <SelectValue placeholder="Pick a provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {settings.providers.map((setting) => (
                      <SelectItem key={setting.provider} value={setting.provider}>
                        {PROVIDER_LABELS[setting.provider]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Input
                label="Default chat model"
                id="default-chat-model"
                placeholder="Model id"
                value={draft.defaultChatModel}
                onChange={(event) =>
                  setDraft({ ...draft, defaultChatModel: event.target.value })
                }
              />
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <span className="text-sm font-medium text-fg-primary">Embeddings</span>
                <div className="grid grid-cols-3 gap-4">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-fg-tertiary">Provider</span>
                    <span className="text-sm text-fg-secondary">
                      {PROVIDER_LABELS[settings.embeddingProvider]}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-xs text-fg-tertiary">Model</span>
                    <span className="truncate text-sm text-fg-secondary">
                      {settings.embeddingModel}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-fg-tertiary">Dimensions</span>
                    <span className="text-sm text-fg-secondary">{settings.embeddingDim}</span>
                  </div>
                </div>
                <p className="text-xs text-warning">
                  Embedding configuration applies to new knowledge bases only.
                </p>
              </div>
            </CardBody>
          </Card>

          <div className="flex justify-end">
            <Button loading={saveSettings.isPending} onClick={handleSave}>
              Save changes
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
