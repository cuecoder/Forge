import { Controller, useFormContext } from 'react-hook-form'
import { Field, Input } from '@/ui/components/Input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import type { LlmProvider } from '@forge/contracts'
import type { AgentFormInput } from './AgentForm'

/** Sentinel Select value for "use the workspace default" (Radix items cannot be empty). */
const PLATFORM_DEFAULT = 'platform-default'

const PROVIDER_LABELS: Record<LlmProvider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  ollama: 'Ollama',
}

const MODEL_SUGGESTIONS: Record<LlmProvider, string[]> = {
  anthropic: ['claude-opus-4-8', 'claude-sonnet-5'],
  openai: ['gpt-4o', 'gpt-4o-mini'],
  ollama: ['llama3.1', 'qwen2.5'],
}

/**
 * Provider select (null = platform default) plus a model input with
 * per-provider datalist suggestions once a concrete provider is chosen.
 */
export function ModelSelect() {
  const { control, watch, setValue } = useFormContext<AgentFormInput>()
  const provider = watch('provider') ?? null

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Controller
        name="provider"
        control={control}
        render={({ field }) => (
          <Field label="Provider" htmlFor="agent-provider">
            <Select
              value={field.value ?? PLATFORM_DEFAULT}
              onValueChange={(next) => {
                const value =
                  next === PLATFORM_DEFAULT ? null : (next as LlmProvider)
                field.onChange(value)
                // Model names are provider-specific; clear on any switch.
                setValue('model', null, { shouldDirty: true })
              }}
            >
              <SelectTrigger id="agent-provider">
                <SelectValue placeholder="Platform default" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={PLATFORM_DEFAULT}>Platform default</SelectItem>
                {(Object.keys(PROVIDER_LABELS) as LlmProvider[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {PROVIDER_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-fg-tertiary">
              Platform default uses the workspace LLM settings.
            </p>
          </Field>
        )}
      />

      {provider && (
        <div>
          <Controller
            name="model"
            control={control}
            render={({ field, fieldState }) => (
              <Input
                id="agent-model"
                label="Model"
                list="agent-model-suggestions"
                placeholder={MODEL_SUGGESTIONS[provider][0]}
                autoComplete="off"
                value={field.value ?? ''}
                onChange={(event) => field.onChange(event.target.value || null)}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
          <datalist id="agent-model-suggestions">
            {MODEL_SUGGESTIONS[provider].map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
        </div>
      )}
    </div>
  )
}
