import { useMutation } from '@tanstack/react-query'
import { IconAlertCircle, IconCircleCheck } from '@tabler/icons-react'
import type { LlmProvider, LlmProviderSetting } from '@forge/contracts'
import { settingsApi } from '@/api/endpoints'
import { normalizeError } from '@/api/errors'
import { Button } from '@/ui/components/Button'
import { Card, CardBody, CardFooter, CardHeader } from '@/ui/components/Card'
import { Input } from '@/ui/components/Input'
import { Switch } from '@/ui/components/Switch'

export const PROVIDER_LABELS: Record<LlmProvider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  ollama: 'Ollama',
}

export interface ProviderDraft {
  enabled: boolean
  /** New key typed by the user; empty string means "keep the stored key". */
  apiKey: string
  baseUrl: string
}

interface ProviderCardProps {
  setting: LlmProviderSetting
  draft: ProviderDraft
  onChange: (patch: Partial<ProviderDraft>) => void
}

export function ProviderCard({ setting, draft, onChange }: ProviderCardProps) {
  const label = PROVIDER_LABELS[setting.provider]

  const test = useMutation({
    mutationFn: () => settingsApi.testLlm({ provider: setting.provider }),
    meta: { silentError: true },
  })

  const failureMessage = test.error
    ? normalizeError(test.error).message
    : test.data && !test.data.ok
      ? (test.data.message ?? 'Connection failed')
      : null

  return (
    <Card>
      <CardHeader className="items-center">
        <h3 className="text-md font-semibold text-fg-primary">{label}</h3>
        <Switch
          checked={draft.enabled}
          onCheckedChange={(enabled) => onChange({ enabled })}
          aria-label={`${label} enabled`}
        />
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-fg-primary">API key</span>
          <span className="font-mono text-sm text-fg-secondary">
            {setting.apiKeyMasked ?? 'Not configured'}
          </span>
        </div>
        <Input
          label="Replace key"
          id={`${setting.provider}-api-key`}
          type="password"
          placeholder="Paste a new API key"
          autoComplete="new-password"
          value={draft.apiKey}
          onChange={(event) => onChange({ apiKey: event.target.value })}
        />
        {setting.provider === 'ollama' && (
          <Input
            label="Base URL"
            id="ollama-base-url"
            placeholder="http://localhost:11434"
            value={draft.baseUrl}
            onChange={(event) => onChange({ baseUrl: event.target.value })}
          />
        )}
      </CardBody>
      <CardFooter className="justify-between">
        <Button
          variant="ghost"
          size="sm"
          loading={test.isPending}
          onClick={() => test.mutate()}
        >
          Test connection
        </Button>
        {!test.isPending && test.data?.ok && (
          <span className="inline-flex items-center gap-1.5 text-xs text-success">
            <IconCircleCheck size={14} className="shrink-0" />
            Connected
            {test.data.latencyMs !== undefined && ` · ${test.data.latencyMs} ms`}
          </span>
        )}
        {!test.isPending && failureMessage && (
          <span className="inline-flex items-center gap-1.5 text-xs text-danger">
            <IconAlertCircle size={14} className="shrink-0" />
            {failureMessage}
          </span>
        )}
      </CardFooter>
    </Card>
  )
}
