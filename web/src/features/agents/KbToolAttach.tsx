import { useQuery } from '@tanstack/react-query'
import { Controller, useFormContext } from 'react-hook-form'
import { knowledgeApi, toolsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Combobox } from '@/ui/components/Combobox'
import { Field } from '@/ui/components/Input'
import type { AgentFormInput } from './AgentForm'

const LIST_PARAMS = { pageSize: 100 } as const

/** Multi-select attachment of knowledge bases and tools to the agent. */
export function KbToolAttach() {
  const { control } = useFormContext<AgentFormInput>()

  const kbQuery = useQuery({
    queryKey: qk.kb.list(LIST_PARAMS),
    queryFn: () => knowledgeApi.list(LIST_PARAMS),
  })
  const toolsQuery = useQuery({
    queryKey: qk.tools.list(LIST_PARAMS),
    queryFn: () => toolsApi.list(LIST_PARAMS),
  })

  const kbOptions = (kbQuery.data?.items ?? []).map((kb) => ({
    value: kb.id,
    label: kb.name,
    description: kb.description ?? undefined,
  }))
  const toolOptions = (toolsQuery.data?.items ?? []).map((tool) => ({
    value: tool.id,
    label: tool.displayName,
    description: tool.description || undefined,
  }))

  return (
    <div className="flex flex-col gap-6">
      <Field label="Knowledge bases">
        <Controller
          name="knowledgeBaseIds"
          control={control}
          render={({ field }) => (
            <Combobox
              options={kbOptions}
              values={field.value ?? []}
              onChange={field.onChange}
              placeholder={
                kbQuery.isLoading ? 'Loading knowledge bases…' : 'Attach knowledge bases…'
              }
              emptyText="No knowledge bases found"
            />
          )}
        />
        <p className="text-xs text-fg-tertiary">
          Attached knowledge bases are searched for context when retrieval is enabled.
        </p>
      </Field>

      <Field label="Tools">
        <Controller
          name="toolIds"
          control={control}
          render={({ field }) => (
            <Combobox
              options={toolOptions}
              values={field.value ?? []}
              onChange={field.onChange}
              placeholder={toolsQuery.isLoading ? 'Loading tools…' : 'Attach tools…'}
              emptyText="No tools found"
            />
          )}
        />
        <p className="text-xs text-fg-tertiary">
          Tools the agent may call while answering. Calls run server-side and are
          capped by the max tool steps setting.
        </p>
      </Field>
    </div>
  )
}
