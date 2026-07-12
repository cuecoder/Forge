import { zodResolver } from '@hookform/resolvers/zod'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type KeyboardEvent } from 'react'
import { Controller, useFieldArray, useForm } from 'react-hook-form'
import { z } from 'zod'
import { agentsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { buildEmbedSnippet } from '@/lib/embedSnippet'
import { cn } from '@/lib/utils'
import { Badge } from '@/ui/components/Badge'
import { Button } from '@/ui/components/Button'
import { Card, CardFooter, CardHeader } from '@/ui/components/Card'
import { CodeBlock } from '@/ui/components/CodeBlock'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from '@/ui/components/Dialog'
import { Field, Input } from '@/ui/components/Input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import { Switch } from '@/ui/components/Switch'
import { useToast } from '@/ui/components/Toast'
import type { Agent, UpdateWidgetConfigRequest } from '@forge/contracts'

/** Same shape the contracts WidgetTheme.primaryColor field accepts. */
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

/** Mirrors the contracts WidgetPositionSchema values (local to keep the import type-only). */
const widgetPositionSchema = z.enum(['bottom-right', 'bottom-left'])

const widgetFormSchema = z.object({
  enabled: z.boolean(),
  allowedOrigins: z.array(
    z.object({ url: z.url('Enter a valid URL, e.g. https://example.com') })
  ),
  primaryColor: z
    .string()
    .refine((v) => v === '' || HEX_COLOR_RE.test(v), 'Enter a hex color such as #09f'),
  position: widgetPositionSchema,
  title: z.string(),
  welcomeMessage: z.string(),
  inputPlaceholder: z.string(),
})

type WidgetFormValues = z.infer<typeof widgetFormSchema>

/**
 * This tab renders inside the agent form's <form> element but submits through
 * its own mutations, so Enter in a widget-config input must not implicitly
 * submit the outer agent form.
 */
function suppressImplicitSubmit(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') {
    event.preventDefault()
  }
}

function toWidgetFormValues(agent: Agent): WidgetFormValues {
  const config = agent.widgetConfig
  return {
    enabled: config?.enabled ?? false,
    allowedOrigins: (config?.allowedOrigins ?? []).map((url) => ({ url })),
    primaryColor: config?.theme.primaryColor ?? '',
    position: config?.theme.position ?? 'bottom-right',
    title: config?.theme.title ?? '',
    welcomeMessage: config?.theme.welcomeMessage ?? '',
    inputPlaceholder: config?.theme.inputPlaceholder ?? '',
  }
}

function toWidgetConfigPatch(values: WidgetFormValues): UpdateWidgetConfigRequest {
  return {
    enabled: values.enabled,
    allowedOrigins: values.allowedOrigins.map((origin) => origin.url),
    theme: {
      primaryColor: values.primaryColor || undefined,
      position: values.position,
      title: values.title || undefined,
      welcomeMessage: values.welcomeMessage || undefined,
      inputPlaceholder: values.inputPlaceholder || undefined,
    },
  }
}

interface TokenDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  token: string
  title: string
}

/** One-time reveal of a full public token, shared by publish and rotate flows. */
export function TokenDialog({ open, onOpenChange, token, title }: TokenDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader
          title={title}
          description="Use this token in the embed snippet on your site."
        />
        <div className="flex flex-col gap-2 pt-4">
          <CodeBlock code={token} />
          <p className="text-xs text-warning">
            Shown once — copy it now. Only a hash is stored, so it cannot be
            displayed again.
          </p>
        </div>
        <DialogFooter>
          <Button type="button" variant="primary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface EmbedTabProps {
  agent: Agent
  /** Full token revealed at publish/rotate in this session, if any. */
  fullToken: string | null
  onFullToken: (token: string | null) => void
}

export function EmbedTab({ agent, fullToken, onFullToken }: EmbedTabProps) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false)
  const isPublished = agent.publicTokenPrefix !== null

  const widgetForm = useForm<WidgetFormValues>({
    resolver: zodResolver(widgetFormSchema),
    values: toWidgetFormValues(agent),
    resetOptions: { keepDirtyValues: true },
  })
  const originsArray = useFieldArray({
    control: widgetForm.control,
    name: 'allowedOrigins',
  })

  const publishMutation = useMutation({
    mutationFn: () => agentsApi.publish(agent.id),
    onSuccess: (res) => {
      onFullToken(res.publicToken)
      setTokenDialogOpen(true)
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
      toast('Agent published', 'success')
    },
  })

  const saveWidgetMutation = useMutation({
    mutationFn: (values: WidgetFormValues) =>
      agentsApi.updateWidgetConfig(agent.id, toWidgetConfigPatch(values)),
    onSuccess: (_agent, values) => {
      widgetForm.reset(values)
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
      toast('Widget settings saved', 'success')
    },
  })

  if (!isPublished) {
    return (
      <>
        <Card className="max-w-[720px]">
          <div className="flex flex-col items-start gap-3">
            <h2 className="text-md font-semibold text-fg-primary">
              Publish this agent
            </h2>
            <p className="text-sm text-fg-secondary">
              Publishing generates a public token so the chat widget can be
              embedded on your sites. The token authorizes chatting with this
              agent only, and requests are rate-limited and restricted to the
              origins you allow.
            </p>
            <Button
              type="button"
              variant="brand"
              loading={publishMutation.isPending}
              onClick={() => publishMutation.mutate()}
            >
              Publish agent
            </Button>
          </div>
        </Card>
        <TokenDialog
          open={tokenDialogOpen}
          onOpenChange={setTokenDialogOpen}
          token={fullToken ?? ''}
          title="Agent published"
        />
      </>
    )
  }

  const snippetToken = fullToken ?? `${agent.publicTokenPrefix}…`
  const snippet = buildEmbedSnippet({
    token: snippetToken,
    apiOrigin: window.location.origin,
  })

  const { errors } = widgetForm.formState

  return (
    <div
      className="flex max-w-[720px] flex-col gap-6"
      onKeyDownCapture={suppressImplicitSubmit}
    >
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <h2 className="text-md font-semibold text-fg-primary">Publication</h2>
            <p className="text-sm text-fg-secondary">
              This agent is reachable through the public widget endpoint.
            </p>
          </div>
          <Badge variant="active">Published</Badge>
        </CardHeader>
        <div className="flex items-center gap-2">
          <span className="text-sm text-fg-secondary">Public token</span>
          <code className="rounded-md bg-surface-raised px-2 py-0.5 font-mono text-sm text-fg-primary">
            {agent.publicTokenPrefix}…
          </code>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <h2 className="text-md font-semibold text-fg-primary">Widget</h2>
            <p className="text-sm text-fg-secondary">
              Appearance and access settings for the embedded chat bubble.
            </p>
          </div>
          <Controller
            name="enabled"
            control={widgetForm.control}
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                label={field.value ? 'Enabled' : 'Disabled'}
              />
            )}
          />
        </CardHeader>

        <div className="flex flex-col gap-6">
          <Field label="Allowed origins">
            <div className="flex flex-col gap-2">
              {originsArray.fields.length === 0 && (
                <p className="text-sm text-fg-tertiary">
                  No origins yet — the widget will not load anywhere until you
                  add one.
                </p>
              )}
              {originsArray.fields.map((row, index) => (
                <div key={row.id} className="flex items-start gap-2">
                  <div className="flex-1">
                    <Controller
                      name={`allowedOrigins.${index}.url`}
                      control={widgetForm.control}
                      render={({ field, fieldState }) => (
                        <Input
                          id={`widget-origin-${index}`}
                          placeholder="https://example.com"
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          error={fieldState.error?.message}
                        />
                      )}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove origin"
                    className="shrink-0"
                    onClick={() => originsArray.remove(index)}
                  >
                    <IconTrash size={16} />
                  </Button>
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => originsArray.append({ url: '' })}
                >
                  <IconPlus size={14} />
                  Add origin
                </Button>
              </div>
            </div>
            <p className="text-xs text-fg-tertiary">
              Only pages served from these origins can load the widget (CORS
              allowlist).
            </p>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Controller
              name="primaryColor"
              control={widgetForm.control}
              render={({ field, fieldState }) => (
                <Field
                  label="Primary color"
                  htmlFor="widget-primary-color"
                  error={fieldState.error?.message}
                >
                  <div className="relative">
                    <span
                      aria-hidden
                      className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 rounded-sm border border-border-strong bg-surface-raised"
                      style={
                        HEX_COLOR_RE.test(field.value)
                          ? { backgroundColor: field.value }
                          : undefined
                      }
                    />
                    <input
                      id="widget-primary-color"
                      placeholder="#09f"
                      autoComplete="off"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      className={cn(
                        'h-9 w-full rounded-md border border-border bg-surface pl-9 pr-3',
                        'font-mono text-sm text-fg-primary placeholder:text-fg-tertiary',
                        'transition-[border-color,box-shadow] duration-150',
                        'focus:outline-none focus:border-brand focus:shadow-focus',
                        fieldState.error &&
                          'border-danger focus:border-danger focus:shadow-focus-danger'
                      )}
                    />
                  </div>
                </Field>
              )}
            />

            <Controller
              name="position"
              control={widgetForm.control}
              render={({ field }) => (
                <Field label="Position" htmlFor="widget-position">
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="widget-position">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bottom-right">Bottom right</SelectItem>
                      <SelectItem value="bottom-left">Bottom left</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
          </div>

          <Controller
            name="title"
            control={widgetForm.control}
            render={({ field }) => (
              <Input
                id="widget-title"
                label="Title"
                placeholder={agent.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.title?.message}
              />
            )}
          />
          <Controller
            name="welcomeMessage"
            control={widgetForm.control}
            render={({ field }) => (
              <Input
                id="widget-welcome"
                label="Welcome message"
                placeholder="Hi! How can I help?"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.welcomeMessage?.message}
              />
            )}
          />
          <Controller
            name="inputPlaceholder"
            control={widgetForm.control}
            render={({ field }) => (
              <Input
                id="widget-placeholder"
                label="Input placeholder"
                placeholder="Ask a question…"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.inputPlaceholder?.message}
              />
            )}
          />
        </div>

        <CardFooter className="justify-end">
          <Button
            type="button"
            variant="primary"
            loading={saveWidgetMutation.isPending}
            onClick={() =>
              void widgetForm.handleSubmit((values) =>
                saveWidgetMutation.mutate(values)
              )()
            }
          >
            Save widget settings
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <h2 className="text-md font-semibold text-fg-primary">Embed snippet</h2>
            <p className="text-sm text-fg-secondary">
              Paste this tag before the closing body tag of your site.
            </p>
          </div>
        </CardHeader>
        <CodeBlock code={snippet} language="html" />
        <p className="mt-2 text-xs text-fg-tertiary">
          The snippet points at this console&apos;s origin — replace the host with
          your production Forge origin before shipping.
          {fullToken === null &&
            ' The token is masked here; paste the full token you saved when the agent was published.'}
        </p>
      </Card>

      <TokenDialog
        open={tokenDialogOpen}
        onOpenChange={setTokenDialogOpen}
        token={fullToken ?? ''}
        title="Agent published"
      />
    </div>
  )
}
