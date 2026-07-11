import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { Input } from '@/ui/components/Input'
import { RadioCard, RadioGroup } from '@/ui/components/RadioGroup'
import type { SetupFormValues } from './setupForm'

/** Step 3 — optional model provider connection for the new workspace. */
export function StepProvider() {
  const {
    control,
    formState: { errors },
  } = useFormContext<SetupFormValues>()
  const provider = useWatch({ control, name: 'provider' })

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-secondary">
        Optional — connect a model provider now, or add one later in settings.
      </p>

      <Controller
        name="provider"
        control={control}
        render={({ field }) => (
          <RadioGroup value={field.value} onValueChange={field.onChange}>
            <RadioCard
              value="anthropic"
              title="Anthropic"
              description="Use Anthropic models for agent chat."
            />
            <RadioCard
              value="openai"
              title="OpenAI"
              description="Use OpenAI models for agent chat."
            />
            <RadioCard
              value="skip"
              title="Skip for now"
              description="Agents can't chat until a provider is connected."
            />
          </RadioGroup>
        )}
      />

      {provider !== 'skip' && (
        <div className="flex flex-col gap-1.5">
          <Controller
            name="apiKey"
            control={control}
            render={({ field }) => (
              <Input
                label="API key"
                id="setup-api-key"
                type="password"
                placeholder="Paste your API key"
                autoComplete="off"
                spellCheck={false}
                error={errors.apiKey?.message}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
          <p className="text-xs text-fg-tertiary">
            Keys are stored encrypted and never displayed again.
          </p>
        </div>
      )}
    </div>
  )
}
