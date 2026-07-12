import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { IconAlertTriangle, IconPlayerPlay } from '@tabler/icons-react'
import type { TestToolResponse, Tool, ToolInputField } from '@forge/contracts'
import { toolsApi } from '@/api/endpoints'
import { Badge } from '@/ui/components/Badge'
import { Button } from '@/ui/components/Button'
import { Card } from '@/ui/components/Card'
import { Checkbox } from '@/ui/components/Checkbox'
import { CodeBlock } from '@/ui/components/CodeBlock'
import { Field, Input } from '@/ui/components/Input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'

function statusVariant(status: number): 'active' | 'warning' | 'error' {
  if (status >= 200 && status < 300) return 'active'
  if (status >= 300 && status < 400) return 'warning'
  return 'error'
}

function formatUnknown(value: unknown): string {
  if (value === undefined || value === null) return 'null'
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function formatRequest(result: TestToolResponse): string {
  const headerLines = Object.entries(result.request.headers).map(
    ([name, value]) => `${name}: ${value}`
  )
  return [`${result.request.method} ${result.request.url}`, ...headerLines].join('\n')
}

function ResultBlock({
  label,
  hint,
  code,
}: {
  label: string
  hint?: string
  code: string
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-fg-primary">{label}</p>
        {hint && <p className="text-xs text-fg-tertiary">{hint}</p>}
      </div>
      <CodeBlock code={code} maxHeight={280} />
    </div>
  )
}

interface TestRunPanelProps {
  tool: Tool
}

/** Runs a saved tool against its real endpoint with args typed by the operator. */
export function TestRunPanel({ tool }: TestRunPanelProps) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [flags, setFlags] = useState<Record<string, boolean>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})

  const run = useMutation({
    mutationFn: (args: Record<string, unknown>) => toolsApi.test(tool.id, { args }),
  })

  function setValue(name: string, value: string) {
    setValues((prev) => ({ ...prev, [name]: value }))
  }

  function buildArgs(): Record<string, unknown> | null {
    const args: Record<string, unknown> = {}
    const nextErrors: Record<string, string> = {}
    for (const field of tool.inputFields) {
      if (field.type === 'boolean') {
        args[field.name] = flags[field.name] ?? false
        continue
      }
      const raw = (values[field.name] ?? '').trim()
      if (raw === '') {
        if (field.required) nextErrors[field.name] = 'Required'
        continue
      }
      if (field.type === 'number') {
        const parsed = Number(raw)
        if (Number.isNaN(parsed)) {
          nextErrors[field.name] = 'Enter a number'
          continue
        }
        args[field.name] = parsed
      } else {
        args[field.name] = raw
      }
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length > 0 ? null : args
  }

  function onRun() {
    const args = buildArgs()
    if (args) run.mutate(args)
  }

  function renderField(field: ToolInputField) {
    const label = field.required ? field.name : `${field.name} (optional)`
    if (field.type === 'boolean') {
      return (
        <Field label={label}>
          <Checkbox
            checked={flags[field.name] ?? false}
            onCheckedChange={(checked) =>
              setFlags((prev) => ({ ...prev, [field.name]: checked }))
            }
            label={field.description || field.name}
          />
        </Field>
      )
    }
    if (field.type === 'enum') {
      return (
        <Field label={label} error={errors[field.name]}>
          <Select
            value={values[field.name] ?? ''}
            onValueChange={(value) => setValue(field.name, value)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select a value" />
            </SelectTrigger>
            <SelectContent>
              {(field.enumValues ?? []).map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )
    }
    return (
      <Input
        label={label}
        id={`test-arg-${field.name}`}
        type={field.type === 'number' ? 'number' : 'text'}
        value={values[field.name] ?? ''}
        onChange={(event) => setValue(field.name, event.target.value)}
        error={errors[field.name]}
        placeholder={field.description || undefined}
      />
    )
  }

  const result = run.data

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        {tool.inputFields.length === 0 ? (
          <p className="text-sm text-fg-secondary">This tool takes no inputs.</p>
        ) : (
          tool.inputFields.map((field) => (
            <div key={field.name} className="flex flex-col gap-1">
              {renderField(field)}
              {field.type !== 'boolean' && field.description && (
                <p className="text-xs text-fg-tertiary">{field.description}</p>
              )}
            </div>
          ))
        )}
        <div>
          <Button variant="primary" loading={run.isPending} onClick={onRun} type="button">
            {!run.isPending && <IconPlayerPlay size={16} />}
            Run test
          </Button>
        </div>
      </div>

      {result && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Badge variant={statusVariant(result.status)}>
              {result.status > 0 ? `HTTP ${result.status}` : 'No response'}
            </Badge>
            <Badge variant="default">{Math.round(result.durationMs)} ms</Badge>
          </div>
          {result.error && (
            <Card className="border-danger/20 bg-danger-bg hover:border-danger/20 hover:shadow-card">
              <div className="flex items-start gap-3">
                <IconAlertTriangle size={18} className="mt-0.5 shrink-0 text-danger" />
                <div className="flex flex-col gap-1">
                  <p className="text-base font-medium text-danger">Call failed</p>
                  <p className="text-sm text-fg-secondary">{result.error}</p>
                </div>
              </div>
            </Card>
          )}
          <ResultBlock
            label="Request"
            hint="Secret header values are redacted."
            code={formatRequest(result)}
          />
          <ResultBlock label="Raw response" code={formatUnknown(result.rawBody)} />
          <ResultBlock label="Mapped result" code={formatUnknown(result.mappedResult)} />
        </div>
      )}
    </div>
  )
}
