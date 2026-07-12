import { IconTrash } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { Input } from './Input'
import type { KeyValuePair } from '@forge/contracts'

interface KeyValueEditorProps {
  pairs: KeyValuePair[]
  onChange: (pairs: KeyValuePair[]) => void
  namePlaceholder?: string
  valuePlaceholder?: string
  /** Renders values in the mono font (headers, secrets, template strings). */
  valueMono?: boolean
  addLabel?: string
  className?: string
}

export function KeyValueEditor({
  pairs,
  onChange,
  namePlaceholder = 'Name',
  valuePlaceholder = 'Value',
  valueMono = false,
  addLabel = 'Add',
  className,
}: KeyValueEditorProps) {
  function updateAt(index: number, patch: Partial<KeyValuePair>) {
    onChange(pairs.map((pair, i) => (i === index ? { ...pair, ...patch } : pair)))
  }

  function removeAt(index: number) {
    onChange(pairs.filter((_, i) => i !== index))
  }

  function add() {
    onChange([...pairs, { name: '', value: '' }])
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {pairs.map((pair, index) => (
        <div key={index} className="flex items-center gap-2">
          <div className="flex-1">
            <Input
              value={pair.name}
              onChange={(event) => updateAt(index, { name: event.target.value })}
              placeholder={namePlaceholder}
              aria-label={namePlaceholder}
            />
          </div>
          <div className="flex-1">
            <Input
              value={pair.value}
              onChange={(event) => updateAt(index, { value: event.target.value })}
              placeholder={valuePlaceholder}
              aria-label={valuePlaceholder}
              className={cn(valueMono && 'font-mono text-sm')}
            />
          </div>
          <button
            type="button"
            onClick={() => removeAt(index)}
            aria-label="Remove row"
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-pill text-fg-tertiary',
              'transition-colors duration-100 hover:bg-surface-raised hover:text-danger',
              'focus-visible:outline-none focus-visible:shadow-focus'
            )}
          >
            <IconTrash size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={add}
        className="self-start text-sm font-medium text-brand transition-colors duration-100 hover:text-brand-hover hover:underline focus-visible:outline-none focus-visible:shadow-focus rounded-sm"
      >
        + {addLabel}
      </button>
    </div>
  )
}
