import { zodResolver } from '@hookform/resolvers/zod'
import { IconCode } from '@tabler/icons-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
} from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { agentsApi } from '@/api/endpoints'
import { ApiError } from '@/api/errors'
import { qk } from '@/api/queryKeys'
import { Button } from '@/ui/components/Button'
import { EmptyState } from '@/ui/components/EmptyState'
import { Field, Input } from '@/ui/components/Input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import { Switch } from '@/ui/components/Switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/components/Tabs'
import { useToast } from '@/ui/components/Toast'
import { DangerZone } from './DangerZone'
import { EmbedTab } from './EmbedTab'
import { KbToolAttach } from './KbToolAttach'
import { ModelSelect } from './ModelSelect'
import { PromptEditor } from './PromptEditor'
import type { Agent } from '@forge/contracts'
import type { FieldPath } from 'react-hook-form'

/**
 * Local mirror of the contracts CreateAgentRequestSchema, tightened to the
 * ranges the builder UI offers (the API only enforces the lower bounds).
 * Kept local because runtime imports from @forge/contracts (CJS dist resolved
 * outside node_modules) break the production bundle; the mutation calls below
 * still type-check the output against the contracts CreateAgentRequest type.
 */
const agentFormSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
  systemPrompt: z.string().default(''),
  provider: z.enum(['anthropic', 'openai', 'ollama']).nullable().optional(),
  model: z.string().nullable().optional(),
  retrievalEnabled: z.boolean().default(true),
  retrievalTopK: z
    .number('Enter a number')
    .int('Must be a whole number')
    .min(1, 'Must be between 1 and 20')
    .max(20, 'Must be between 1 and 20'),
  maxToolSteps: z
    .number('Enter a number')
    .int('Must be a whole number')
    .min(1, 'Must be between 1 and 10')
    .max(10, 'Must be between 1 and 10'),
  knowledgeBaseIds: z.array(z.string()).default([]),
  toolIds: z.array(z.string()).default([]),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
})

export type AgentFormInput = z.input<typeof agentFormSchema>
export type AgentFormValues = z.output<typeof agentFormSchema>

function toFormDefaults(agent?: Agent): AgentFormInput {
  if (!agent) {
    return {
      name: '',
      description: '',
      systemPrompt: '',
      provider: null,
      model: null,
      retrievalEnabled: true,
      retrievalTopK: 6,
      maxToolSteps: 6,
      knowledgeBaseIds: [],
      toolIds: [],
      status: 'draft',
    }
  }
  return {
    name: agent.name,
    description: agent.description ?? '',
    systemPrompt: agent.systemPrompt,
    provider: agent.provider,
    model: agent.model,
    retrievalEnabled: agent.retrievalEnabled,
    retrievalTopK: agent.retrievalTopK,
    maxToolSteps: agent.maxToolSteps,
    knowledgeBaseIds: agent.knowledgeBaseIds,
    toolIds: agent.toolIds,
    status: agent.status,
  }
}

const FORM_FIELDS = new Set(Object.keys(toFormDefaults()))

function ConfigureTab() {
  const { control, watch } = useFormContext<AgentFormInput>()
  const retrievalEnabled = watch('retrievalEnabled') ?? true

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Controller
          name="name"
          control={control}
          render={({ field, fieldState }) => (
            <Input
              id="agent-name"
              label="Name"
              placeholder="Support assistant"
              value={field.value ?? ''}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          name="description"
          control={control}
          render={({ field, fieldState }) => (
            <Input
              id="agent-description"
              label="Description"
              placeholder="What this agent does"
              value={field.value ?? ''}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
      </div>

      <PromptEditor />

      <ModelSelect />

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-md font-semibold text-fg-primary">Retrieval</h2>
          <p className="text-sm text-fg-secondary">
            Search attached knowledge bases for context before answering.
          </p>
        </div>
        <Controller
          name="retrievalEnabled"
          control={control}
          render={({ field }) => (
            <Switch
              checked={field.value ?? true}
              onCheckedChange={field.onChange}
              label="Enable retrieval"
            />
          )}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Controller
            name="retrievalTopK"
            control={control}
            render={({ field, fieldState }) => (
              <Input
                id="agent-top-k"
                label="Top K results"
                type="number"
                min={1}
                max={20}
                disabled={!retrievalEnabled}
                value={field.value ?? ''}
                onChange={(event) =>
                  field.onChange(
                    event.target.value === '' ? undefined : Number(event.target.value)
                  )
                }
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
          <Controller
            name="maxToolSteps"
            control={control}
            render={({ field, fieldState }) => (
              <Input
                id="agent-max-tool-steps"
                label="Max tool steps"
                type="number"
                min={1}
                max={10}
                value={field.value ?? ''}
                onChange={(event) =>
                  field.onChange(
                    event.target.value === '' ? undefined : Number(event.target.value)
                  )
                }
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
        </div>
      </section>

      <Controller
        name="status"
        control={control}
        render={({ field }) => (
          <Field label="Status" htmlFor="agent-status" className="sm:max-w-[344px]">
            <Select value={field.value ?? 'draft'} onValueChange={field.onChange}>
              <SelectTrigger id="agent-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="active">Active</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-fg-tertiary">
              Only active agents can chat and serve the widget.
            </p>
          </Field>
        )}
      />
    </div>
  )
}

interface AgentFormProps {
  /** Present in edit mode; absent when creating a new agent. */
  agent?: Agent
}

export function AgentForm({ agent }: AgentFormProps) {
  const isEdit = agent !== undefined
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [fullToken, setFullToken] = useState<string | null>(null)

  const form = useForm<AgentFormInput, unknown, AgentFormValues>({
    resolver: zodResolver(agentFormSchema),
    defaultValues: toFormDefaults(agent),
  })

  function applyServerFieldErrors(error: unknown) {
    if (!(error instanceof ApiError) || !error.details) return
    for (const [field, messages] of Object.entries(error.details)) {
      if (FORM_FIELDS.has(field) && messages.length > 0) {
        form.setError(field as FieldPath<AgentFormInput>, {
          type: 'server',
          message: messages[0],
        })
      }
    }
  }

  const createMutation = useMutation({
    mutationFn: (values: AgentFormValues) => agentsApi.create(values),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
      toast('Agent created', 'success')
      navigate(`/agents/${created.id}/edit`)
    },
    onError: applyServerFieldErrors,
  })

  const updateMutation = useMutation({
    mutationFn: (values: AgentFormValues) => agentsApi.update(agent?.id ?? '', values),
    onSuccess: (_updated, values) => {
      form.reset(values)
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
      toast('Agent saved', 'success')
    },
    onError: applyServerFieldErrors,
  })

  const saving = createMutation.isPending || updateMutation.isPending

  const onSubmit = form.handleSubmit((values) => {
    if (isEdit) updateMutation.mutate(values)
    else createMutation.mutate(values)
  })

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col">
        <div className="flex-1 px-6">
          <Tabs defaultValue="configure">
            <TabsList>
              <TabsTrigger value="configure">Configure</TabsTrigger>
              <TabsTrigger value="knowledge">Knowledge & tools</TabsTrigger>
              <TabsTrigger value="embed">Widget & embed</TabsTrigger>
              {isEdit && <TabsTrigger value="danger">Danger</TabsTrigger>}
            </TabsList>

            {/* Form fields must stay mounted while other tabs are shown. */}
            <TabsContent
              value="configure"
              forceMount
              className="pb-8 data-[state=inactive]:hidden"
            >
              <ConfigureTab />
            </TabsContent>

            <TabsContent
              value="knowledge"
              forceMount
              className="pb-8 data-[state=inactive]:hidden"
            >
              <div className="max-w-[720px]">
                <KbToolAttach />
              </div>
            </TabsContent>

            <TabsContent
              value="embed"
              forceMount
              className="pb-8 data-[state=inactive]:hidden"
            >
              {agent ? (
                <EmbedTab
                  agent={agent}
                  fullToken={fullToken}
                  onFullToken={setFullToken}
                />
              ) : (
                <div className="max-w-[720px]">
                  <EmptyState
                    icon={<IconCode size={28} />}
                    title="Save the agent first"
                    description="Publishing and the embeddable widget become available once the agent has been created."
                  />
                </div>
              )}
            </TabsContent>

            {agent && (
              <TabsContent value="danger" className="pb-8">
                <DangerZone agent={agent} onFullToken={setFullToken} />
              </TabsContent>
            )}
          </Tabs>
        </div>

        <div className="sticky bottom-0 border-t border-border bg-surface-page px-6 py-4">
          <div className="flex items-center justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={isEdit && !form.formState.isDirty}
            >
              {isEdit ? 'Save changes' : 'Create agent'}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  )
}
