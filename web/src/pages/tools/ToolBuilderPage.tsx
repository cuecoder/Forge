import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Controller, useForm, type FieldErrors, type FieldPath } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconPlayerPlay, IconTool } from '@tabler/icons-react'
import type { z } from 'zod'
import {
  CreateToolRequestSchema,
  type CreateToolRequest,
  type HttpMethod,
  type Tool,
  type ToolAuth,
  type ToolAuthType,
  type ToolInputField,
} from '@forge/contracts'
import { toolsApi } from '@/api/endpoints'
import { ApiError } from '@/api/errors'
import { qk } from '@/api/queryKeys'
import { AUTH_SECRET_FIELDS, authForType, extractPlaceholders, slugifyToolName } from '@/features/tools/lib'
import { TestRunPanel } from '@/features/tools/TestRunPanel'
import { Button } from '@/ui/components/Button'
import { Card } from '@/ui/components/Card'
import { EmptyState } from '@/ui/components/EmptyState'
import { Field, Input, Textarea } from '@/ui/components/Input'
import { JsonSchemaBuilder } from '@/ui/components/JsonSchemaBuilder'
import { KeyValueEditor } from '@/ui/components/KeyValueEditor'
import { PageHeader } from '@/ui/components/PageHeader'
import { RadioCard, RadioGroup } from '@/ui/components/RadioGroup'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import { Skeleton } from '@/ui/components/Skeleton'
import { Switch } from '@/ui/components/Switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/components/Tabs'
import { useToast } from '@/ui/components/Toast'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/ui/components/Tooltip'

type ToolFormInput = z.input<typeof CreateToolRequestSchema>
type ToolFormOutput = z.output<typeof CreateToolRequestSchema>

const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
const BODY_METHODS: HttpMethod[] = ['POST', 'PUT', 'PATCH']

const TAB_IDS = ['request', 'auth', 'inputs', 'response', 'test'] as const
type TabId = (typeof TAB_IDS)[number]

/** Which tab owns each top-level form field, for jumping to the first error. */
const TAB_FIELDS: Record<Exclude<TabId, 'test'>, string[]> = {
  request: [
    'displayName',
    'name',
    'description',
    'method',
    'urlTemplate',
    'headers',
    'queryParams',
    'bodyTemplate',
    'timeoutMs',
  ],
  auth: ['auth'],
  inputs: ['inputFields'],
  response: ['responseMapping'],
}

const EMPTY_FORM: ToolFormInput = {
  name: '',
  displayName: '',
  description: '',
  method: 'GET',
  urlTemplate: '',
  headers: [],
  queryParams: [],
  bodyTemplate: '',
  auth: { type: 'none' },
  inputFields: [],
  responseMapping: '',
  timeoutMs: 10000,
  enabled: true,
}

function toolToForm(tool: Tool): ToolFormInput {
  return {
    name: tool.name,
    displayName: tool.displayName,
    description: tool.description,
    method: tool.method,
    urlTemplate: tool.urlTemplate,
    headers: tool.headers,
    queryParams: tool.queryParams,
    bodyTemplate: tool.bodyTemplate ?? '',
    auth: tool.auth,
    inputFields: tool.inputFields,
    responseMapping: tool.responseMapping ?? '',
    timeoutMs: tool.timeoutMs,
    enabled: tool.enabled,
  }
}

/** Server errors keep their message; schema errors get a friendlier one. */
function fieldError(
  error: { type?: string; message?: string } | undefined,
  fallback: string
): string | undefined {
  if (!error) return undefined
  return error.type === 'server' && error.message ? error.message : fallback
}

const RESPONSE_MAPPING_EXAMPLES: { expression: string; explanation: string }[] = [
  { expression: '$.data.items', explanation: 'Return the items array nested under data.' },
  { expression: '$.results[0]', explanation: 'Return only the first element of results.' },
  { expression: '$.user.email', explanation: 'Return a single nested field.' },
]

export function ToolBuilderPage() {
  const { toolId } = useParams<{ toolId: string }>()
  const isEdit = Boolean(toolId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const tabParam = searchParams.get('tab')
  const tab: TabId = TAB_IDS.includes(tabParam as TabId) ? (tabParam as TabId) : 'request'

  function setTab(next: string) {
    setSearchParams(
      (prev) => {
        const nextParams = new URLSearchParams(prev)
        if (next === 'request') nextParams.delete('tab')
        else nextParams.set('tab', next)
        return nextParams
      },
      { replace: true }
    )
  }

  const toolQuery = useQuery({
    queryKey: qk.tools.detail(toolId ?? 'new'),
    queryFn: () => toolsApi.get(toolId as string),
    enabled: isEdit,
  })
  const tool = toolQuery.data

  const form = useForm<ToolFormInput, unknown, ToolFormOutput>({
    resolver: zodResolver(CreateToolRequestSchema),
    defaultValues: EMPTY_FORM,
  })
  const { errors } = form.formState

  // Auto-slugify stops once the name has been touched by hand (always in edit mode).
  const nameEdited = useRef(isEdit)
  const [secretValues, setSecretValues] = useState<Record<string, string>>({})

  useEffect(() => {
    if (tool) {
      nameEdited.current = true
      form.reset(toolToForm(tool))
    }
  }, [tool, form])

  const method = form.watch('method')
  const urlTemplate = form.watch('urlTemplate')
  const watchedInputFields = form.watch('inputFields')
  const watchedAuth = form.watch('auth')
  const authType: ToolAuthType = watchedAuth?.type ?? 'none'

  const placeholders = useMemo(() => extractPlaceholders(urlTemplate ?? ''), [urlTemplate])
  const inputFieldNames = useMemo(
    () => new Set((watchedInputFields ?? []).map((field) => field.name)),
    [watchedInputFields]
  )

  const hasPendingSecrets = Object.values(secretValues).some((value) => value.trim() !== '')

  const save = useMutation({
    mutationFn: async (payload: CreateToolRequest) => {
      const saved = isEdit
        ? await toolsApi.update(toolId as string, payload)
        : await toolsApi.create(payload)
      const filled = Object.fromEntries(
        Object.entries(secretValues).filter(([, value]) => value.trim() !== '')
      )
      if (Object.keys(filled).length > 0) {
        await toolsApi.setSecrets(saved.id, { secrets: filled })
      }
      return saved
    },
    meta: { silentError: true },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: qk.tools.root })
      setSecretValues({})
      if (isEdit) {
        toast('Changes saved', 'success')
        form.reset(toolToForm(saved))
      } else {
        toast('Tool created', 'success')
        navigate(`/tools/${saved.id}/edit`, { replace: true })
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.details) {
        for (const [path, messages] of Object.entries(error.details)) {
          form.setError(path as FieldPath<ToolFormInput>, {
            type: 'server',
            message: messages.join(' '),
          })
        }
        return
      }
      toast(error instanceof Error ? error.message : 'Saving failed', 'error')
    },
  })

  function onSubmit(values: ToolFormOutput) {
    const payload: CreateToolRequest = {
      ...values,
      urlTemplate: values.urlTemplate.trim(),
      headers: values.headers.filter((pair) => pair.name.trim() !== ''),
      queryParams: values.queryParams.filter((pair) => pair.name.trim() !== ''),
      bodyTemplate:
        BODY_METHODS.includes(values.method) &&
        values.bodyTemplate &&
        values.bodyTemplate.trim() !== ''
          ? values.bodyTemplate
          : null,
      responseMapping:
        values.responseMapping && values.responseMapping.trim() !== ''
          ? values.responseMapping.trim()
          : null,
    }
    save.mutate(payload)
  }

  function onInvalid(invalidErrors: FieldErrors<ToolFormInput>) {
    const keys = Object.keys(invalidErrors)
    for (const tabId of ['request', 'auth', 'inputs', 'response'] as const) {
      if (TAB_FIELDS[tabId].some((field) => keys.includes(field))) {
        setTab(tabId)
        return
      }
    }
  }

  if (isEdit && toolQuery.isPending) {
    return (
      <div className="flex flex-col gap-6 px-6 py-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Skeleton className="h-64 w-full max-w-2xl" />
      </div>
    )
  }

  if (isEdit && toolQuery.isError) {
    return (
      <div className="flex flex-col gap-6 px-6 py-6">
        <PageHeader title="Edit tool" />
        <EmptyState
          icon={<IconTool size={28} />}
          title="Tool not found"
          description="It may have been deleted, or the link is wrong."
          action={{ label: 'Back to tools', onClick: () => navigate('/tools') }}
        />
      </div>
    )
  }

  return (
    <TooltipProvider>
      <form
        onSubmit={form.handleSubmit(onSubmit, onInvalid)}
        noValidate
        className="flex min-h-full flex-col gap-6 px-6 py-6"
      >
        <PageHeader
          title={isEdit ? tool?.displayName ?? 'Edit tool' : 'New tool'}
          description="Define the request, inputs and authentication for this tool."
        />

        <Tabs value={tab} onValueChange={setTab} className="flex-1">
          <TabsList>
            <TabsTrigger value="request">Request</TabsTrigger>
            <TabsTrigger value="auth">Auth</TabsTrigger>
            <TabsTrigger value="inputs">Inputs</TabsTrigger>
            <TabsTrigger value="response">Response</TabsTrigger>
            <TabsTrigger value="test">Test</TabsTrigger>
          </TabsList>

          {/* Request ------------------------------------------------------- */}
          <TabsContent value="request" forceMount className="data-[state=inactive]:hidden">
            <div className="flex max-w-2xl flex-col gap-5">
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Display name"
                  id="tool-display-name"
                  placeholder="Look up order"
                  error={fieldError(errors.displayName, 'Enter a display name.')}
                  {...form.register('displayName', {
                    onChange: (event) => {
                      if (!nameEdited.current) {
                        form.setValue('name', slugifyToolName(event.target.value))
                      }
                    },
                  })}
                />
                <div className="flex flex-col gap-1">
                  <Input
                    label="Name"
                    id="tool-name"
                    placeholder="look_up_order"
                    className="font-mono text-sm"
                    error={fieldError(
                      errors.name,
                      'Use lowercase letters, numbers and underscores, starting with a letter.'
                    )}
                    {...form.register('name', {
                      onChange: () => {
                        nameEdited.current = true
                      },
                    })}
                  />
                  <p className="text-xs text-fg-tertiary">
                    The identifier the model uses to call this tool.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <Textarea
                  label="Description"
                  id="tool-description"
                  rows={3}
                  placeholder="What this tool does and when to use it"
                  {...form.register('description')}
                />
                <p className="text-xs text-fg-tertiary">
                  The model reads this description when deciding whether to call the tool
                  &mdash; be specific.
                </p>
              </div>

              <div className="flex gap-4">
                <Field label="Method" className="w-36 shrink-0">
                  <Controller
                    control={form.control}
                    name="method"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger aria-label="Method">
                          <SelectValue placeholder="Method" />
                        </SelectTrigger>
                        <SelectContent>
                          {METHODS.map((value) => (
                            <SelectItem key={value} value={value}>
                              {value}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Input
                    label="URL template"
                    id="tool-url"
                    className="font-mono text-sm"
                    placeholder="https://api.example.com/orders/{orderId}"
                    error={fieldError(errors.urlTemplate, 'Enter a URL.')}
                    {...form.register('urlTemplate')}
                  />
                  {placeholders.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {placeholders.map((name) =>
                        inputFieldNames.has(name) ? (
                          <span
                            key={name}
                            className="inline-flex items-center rounded-pill bg-brand-muted px-2 py-0.5 font-mono text-xs font-medium text-brand"
                          >
                            {`{${name}}`}
                          </span>
                        ) : (
                          <Tooltip key={name}>
                            <TooltipTrigger asChild>
                              <span className="inline-flex items-center rounded-pill border border-warning/20 bg-warning-bg px-2 py-0.5 font-mono text-xs font-medium text-warning">
                                {`{${name}}`}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>No matching input field</TooltipContent>
                          </Tooltip>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>

              <Field label="Headers">
                <Controller
                  control={form.control}
                  name="headers"
                  render={({ field }) => (
                    <KeyValueEditor
                      pairs={field.value ?? []}
                      onChange={field.onChange}
                      valueMono
                      namePlaceholder="Header"
                      valuePlaceholder="Value"
                      addLabel="Add header"
                    />
                  )}
                />
                <p className="text-xs text-fg-tertiary">
                  Use {'{{secret:key}}'} for secret values.
                </p>
              </Field>

              <Field label="Query parameters">
                <Controller
                  control={form.control}
                  name="queryParams"
                  render={({ field }) => (
                    <KeyValueEditor
                      pairs={field.value ?? []}
                      onChange={field.onChange}
                      namePlaceholder="Parameter"
                      valuePlaceholder="Value"
                      addLabel="Add parameter"
                    />
                  )}
                />
              </Field>

              {BODY_METHODS.includes(method) && (
                <div className="flex flex-col gap-1">
                  <Textarea
                    label="Body template"
                    id="tool-body"
                    rows={6}
                    className="font-mono text-sm"
                    placeholder={'{"orderId": "{orderId}"}'}
                    {...form.register('bodyTemplate')}
                  />
                  <p className="text-xs text-fg-tertiary">
                    {'{placeholders}'} are filled from input fields and {'{{secret:key}}'}{' '}
                    references are resolved when the request is sent.
                  </p>
                </div>
              )}

              <Input
                label="Timeout (ms)"
                id="tool-timeout"
                type="number"
                min={1}
                max={120000}
                className="w-40"
                error={fieldError(errors.timeoutMs, 'Enter a timeout between 1 and 120000 ms.')}
                {...form.register('timeoutMs', { valueAsNumber: true })}
              />
            </div>
          </TabsContent>

          {/* Auth ---------------------------------------------------------- */}
          <TabsContent value="auth" forceMount className="data-[state=inactive]:hidden">
            <div className="flex max-w-2xl flex-col gap-6">
              <Controller
                control={form.control}
                name="auth"
                render={({ field }) => {
                  const value: ToolAuth = field.value ?? { type: 'none' }
                  return (
                    <div className="flex flex-col gap-4">
                      <RadioGroup
                        value={value.type}
                        onValueChange={(type) =>
                          field.onChange(authForType(type as ToolAuthType, value))
                        }
                        className="grid grid-cols-2 gap-3"
                      >
                        <RadioCard
                          value="none"
                          title="No auth"
                          description="The endpoint is public or secured another way."
                        />
                        <RadioCard
                          value="api_key"
                          title="API key"
                          description="Send a key in a header or query parameter."
                        />
                        <RadioCard
                          value="bearer"
                          title="Bearer token"
                          description="Send an Authorization header with a bearer token."
                        />
                        <RadioCard
                          value="basic"
                          title="Basic auth"
                          description="Send a username and password."
                        />
                      </RadioGroup>
                      {value.type === 'api_key' && (
                        <div className="grid grid-cols-2 gap-4">
                          <Field label="Send key in">
                            <Select
                              value={value.in}
                              onValueChange={(location) =>
                                field.onChange({
                                  ...value,
                                  in: location as 'header' | 'query',
                                })
                              }
                            >
                              <SelectTrigger aria-label="Send key in">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="header">Header</SelectItem>
                                <SelectItem value="query">Query parameter</SelectItem>
                              </SelectContent>
                            </Select>
                          </Field>
                          <Input
                            label={value.in === 'query' ? 'Parameter name' : 'Header name'}
                            id="tool-auth-name"
                            className="font-mono text-sm"
                            value={value.name}
                            onChange={(event) =>
                              field.onChange({ ...value, name: event.target.value })
                            }
                          />
                        </div>
                      )}
                      {errors.auth && (
                        <p className="text-xs text-danger">
                          Complete the authentication settings.
                        </p>
                      )}
                    </div>
                  )
                }}
              />
              {authType !== 'none' && (
                <div className="flex flex-col gap-3">
                  <p className="text-sm font-medium text-fg-primary">Secrets</p>
                  {AUTH_SECRET_FIELDS[authType].map(({ key, label }) => (
                    <Input
                      key={key}
                      label={label}
                      id={`tool-secret-${key}`}
                      type="password"
                      autoComplete="new-password"
                      value={secretValues[key] ?? ''}
                      onChange={(event) =>
                        setSecretValues((prev) => ({ ...prev, [key]: event.target.value }))
                      }
                    />
                  ))}
                  <p className="text-xs text-fg-tertiary">
                    Stored encrypted. Leave blank to keep existing.
                  </p>
                </div>
              )}
            </div>
          </TabsContent>

          {/* Inputs -------------------------------------------------------- */}
          <TabsContent value="inputs" forceMount className="data-[state=inactive]:hidden">
            <div className="flex max-w-2xl flex-col gap-3">
              <p className="text-sm text-fg-secondary">
                Define the arguments the model must provide when calling this tool. Names used
                as {'{placeholders}'} in the URL or body are substituted automatically.
              </p>
              <Controller
                control={form.control}
                name="inputFields"
                render={({ field }) => (
                  <JsonSchemaBuilder
                    fields={(field.value ?? []) as ToolInputField[]}
                    onChange={field.onChange}
                  />
                )}
              />
              {errors.inputFields && (
                <p className="text-xs text-danger">
                  Every input field needs a valid name and type.
                </p>
              )}
            </div>
          </TabsContent>

          {/* Response ------------------------------------------------------ */}
          <TabsContent value="response" forceMount className="data-[state=inactive]:hidden">
            <div className="flex max-w-2xl flex-col gap-4">
              <div className="flex flex-col gap-1">
                <Input
                  label="Response mapping"
                  id="tool-response-mapping"
                  className="font-mono text-sm"
                  placeholder="$.data.items"
                  {...form.register('responseMapping')}
                />
                <p className="text-xs text-fg-tertiary">
                  Optional JSONPath applied to the response body before the result is handed to
                  the model.
                </p>
              </div>
              <Card className="hover:border-border-card hover:shadow-card">
                <p className="text-base font-medium text-fg-primary">Examples</p>
                <ul className="mt-3 flex flex-col gap-2">
                  {RESPONSE_MAPPING_EXAMPLES.map(({ expression, explanation }) => (
                    <li key={expression} className="flex items-baseline gap-3 text-sm">
                      <code className="shrink-0 rounded-sm bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-fg-primary">
                        {expression}
                      </code>
                      <span className="text-fg-secondary">{explanation}</span>
                    </li>
                  ))}
                  <li className="text-sm text-fg-secondary">
                    Leave empty to return the entire response body.
                  </li>
                </ul>
              </Card>
            </div>
          </TabsContent>

          {/* Test ---------------------------------------------------------- */}
          <TabsContent value="test" forceMount className="data-[state=inactive]:hidden">
            {isEdit && tool ? (
              <div className="max-w-2xl">
                <TestRunPanel tool={tool} />
              </div>
            ) : (
              <EmptyState
                icon={<IconPlayerPlay size={28} />}
                title="Save first"
                description="Create the tool to run a test call against the real endpoint."
              />
            )}
          </TabsContent>
        </Tabs>

        {/* Sticky save bar ------------------------------------------------- */}
        <div className="sticky bottom-0 z-10 -mx-6 -mb-6 mt-auto flex items-center justify-between gap-4 border-t border-border bg-surface px-6 py-3">
          <div className="flex items-center gap-4">
            <Controller
              control={form.control}
              name="enabled"
              render={({ field }) => (
                <Switch
                  checked={field.value ?? true}
                  onCheckedChange={field.onChange}
                  label="Enabled"
                />
              )}
            />
            {(form.formState.isDirty || hasPendingSecrets) && (
              <span className="text-xs text-fg-tertiary">Unsaved changes</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" onClick={() => navigate('/tools')}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" loading={save.isPending}>
              {isEdit ? 'Save changes' : 'Create tool'}
            </Button>
          </div>
        </div>
      </form>
    </TooltipProvider>
  )
}
