import { useState } from 'react'
import { IconCheck, IconTrash, IconX } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { Input } from './Input'
import type { ToolInputField } from '@forge/contracts'
import type { KeyboardEvent } from 'react'

const NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/

const FIELD_TYPES: ToolInputField['type'][] = ['string', 'number', 'boolean', 'enum']

interface JsonSchemaBuilderProps {
  fields: ToolInputField[]
  onChange: (fields: ToolInputField[]) => void
  className?: string
}

/** Tiny 4px-radius checkbox for the required toggle. */
function CheckToggle({
  checked,
  onToggle,
  label,
}: {
  checked: boolean
  onToggle: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className="inline-flex shrink-0 items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:shadow-focus"
    >
      <span
        aria-hidden
        className={cn(
          'flex h-4 w-4 items-center justify-center rounded-sm border transition-colors duration-100',
          checked ? 'border-brand bg-brand text-white' : 'border-border-strong bg-surface'
        )}
      >
        {checked && <IconCheck size={12} stroke={3} />}
      </span>
      <span className="text-sm text-fg-secondary">{label}</span>
    </button>
  )
}

/** Pill-chip editor for enum values: type + Enter adds, X removes. */
function EnumValuesEditor({
  values,
  onChange,
}: {
  values: string[]
  onChange: (values: string[]) => void
}) {
  const [draft, setDraft] = useState('')

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      const value = draft.trim()
      if (value && !values.includes(value)) onChange([...values, value])
      setDraft('')
    } else if (event.key === 'Backspace' && !draft && values.length > 0) {
      onChange(values.slice(0, -1))
    }
  }

  return (
    <div className="flex min-h-[36px] flex-wrap items-center gap-1 rounded-md border border-border bg-surface px-2 py-1.5 transition-[border-color,box-shadow] duration-150 focus-within:border-brand focus-within:shadow-focus">
      {values.map((value) => (
        <span
          key={value}
          className="inline-flex items-center gap-1 rounded-pill bg-brand-muted px-2 py-0.5 font-mono text-xs font-medium text-brand"
        >
          {value}
          <button
            type="button"
            aria-label={`Remove ${value}`}
            onClick={() => onChange(values.filter((v) => v !== value))}
            className="rounded-pill transition-colors duration-100 hover:text-brand-hover focus-visible:outline-none focus-visible:shadow-focus"
          >
            <IconX size={12} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={values.length === 0 ? 'Type a value and press Enter' : 'Add value…'}
        aria-label="Add enum value"
        className="h-6 min-w-[120px] flex-1 bg-transparent font-mono text-sm text-fg-primary placeholder:font-sans placeholder:text-fg-tertiary focus:outline-none"
      />
    </div>
  )
}

export function JsonSchemaBuilder({ fields, onChange, className }: JsonSchemaBuilderProps) {
  function updateAt(index: number, patch: Partial<ToolInputField>) {
    onChange(fields.map((field, i) => (i === index ? { ...field, ...patch } : field)))
  }

  function setType(index: number, type: ToolInputField['type']) {
    updateAt(index, {
      type,
      enumValues: type === 'enum' ? (fields[index].enumValues ?? []) : undefined,
    })
  }

  function removeAt(index: number) {
    onChange(fields.filter((_, i) => i !== index))
  }

  function add() {
    onChange([...fields, { name: '', type: 'string', description: '', required: true }])
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {fields.map((field, index) => {
        const nameInvalid = field.name.length > 0 && !NAME_PATTERN.test(field.name)
        return (
          <div key={index} className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Input
                  value={field.name}
                  onChange={(event) => updateAt(index, { name: event.target.value })}
                  placeholder="field_name"
                  aria-label="Field name"
                  className="font-mono text-sm"
                />
              </div>
              <select
                value={field.type}
                onChange={(event) => setType(index, event.target.value as ToolInputField['type'])}
                aria-label="Field type"
                className={cn(
                  'h-9 w-28 shrink-0 rounded-md border border-border bg-surface px-3 text-base text-fg-primary',
                  'transition-[border-color,box-shadow] duration-150',
                  'focus:outline-none focus:border-brand focus:shadow-focus'
                )}
              >
                {FIELD_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <CheckToggle
                checked={field.required}
                onToggle={() => updateAt(index, { required: !field.required })}
                label="Required"
              />
              <button
                type="button"
                onClick={() => removeAt(index)}
                aria-label="Remove field"
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-pill text-fg-tertiary',
                  'transition-colors duration-100 hover:bg-surface-raised hover:text-danger',
                  'focus-visible:outline-none focus-visible:shadow-focus'
                )}
              >
                <IconTrash size={16} />
              </button>
            </div>
            {nameInvalid && (
              <p className="text-xs text-danger">
                Names must start with a letter or underscore and contain only letters, numbers, and
                underscores.
              </p>
            )}
            <Input
              value={field.description}
              onChange={(event) => updateAt(index, { description: event.target.value })}
              placeholder="What the model should pass in this field"
              aria-label="Field description"
            />
            {field.type === 'enum' && (
              <EnumValuesEditor
                values={field.enumValues ?? []}
                onChange={(enumValues) => updateAt(index, { enumValues })}
              />
            )}
          </div>
        )
      })}
      <button
        type="button"
        onClick={add}
        className="self-start rounded-sm text-sm font-medium text-brand transition-colors duration-100 hover:text-brand-hover hover:underline focus-visible:outline-none focus-visible:shadow-focus"
      >
        + Add field
      </button>
    </div>
  )
}
