import { useEffect, useMemo, useRef, useState } from 'react'
import { IconCheck, IconSelector, IconX } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import type { KeyboardEvent, RefObject } from 'react'

export interface ComboboxOption {
  value: string
  label: string
  description?: string
}

interface ComboboxProps {
  options: ComboboxOption[]
  values: string[]
  onChange: (values: string[]) => void
  placeholder?: string
  emptyText?: string
  disabled?: boolean
  className?: string
}

/** Closes the panel on any pointer-down outside the given root element. */
function useOutsideClick(ref: RefObject<HTMLElement>, onOutside: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return
    function handle(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) onOutside()
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [ref, onOutside, active])
}

export function Combobox({
  options,
  values,
  onChange,
  placeholder = 'Select…',
  emptyText = 'No results',
  disabled = false,
  className,
}: ComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlighted, setHighlighted] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useOutsideClick(rootRef, () => setOpen(false), open)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(needle) ||
        option.description?.toLowerCase().includes(needle)
    )
  }, [options, query])

  const selected = useMemo(
    () => values.map((value) => options.find((o) => o.value === value)).filter(Boolean) as ComboboxOption[],
    [values, options]
  )

  useEffect(() => {
    if (open) {
      setQuery('')
      setHighlighted(0)
      // Focus after the panel mounts.
      requestAnimationFrame(() => searchRef.current?.focus())
    }
  }, [open])

  useEffect(() => {
    setHighlighted(0)
  }, [query])

  useEffect(() => {
    const item = listRef.current?.children[highlighted] as HTMLElement | undefined
    item?.scrollIntoView({ block: 'nearest' })
  }, [highlighted])

  function toggle(value: string) {
    if (values.includes(value)) onChange(values.filter((v) => v !== value))
    else onChange([...values, value])
  }

  function remove(value: string) {
    onChange(values.filter((v) => v !== value))
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setHighlighted((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)))
        break
      case 'ArrowUp':
        event.preventDefault()
        setHighlighted((i) => Math.max(i - 1, 0))
        break
      case 'Enter': {
        event.preventDefault()
        const option = filtered[highlighted]
        if (option) toggle(option.value)
        break
      }
      case 'Escape':
        event.preventDefault()
        setOpen(false)
        break
    }
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'flex min-h-[36px] w-full items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-left',
          'transition-[border-color,box-shadow] duration-150',
          'focus-visible:outline-none focus-visible:border-brand focus-visible:shadow-focus',
          open && 'border-brand shadow-focus',
          disabled && 'cursor-not-allowed bg-surface-raised opacity-60'
        )}
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {selected.length === 0 ? (
            <span className="text-base text-fg-tertiary">{placeholder}</span>
          ) : (
            selected.map((option) => (
              <span
                key={option.value}
                className="inline-flex items-center gap-1 rounded-pill bg-brand-muted px-2 py-0.5 text-xs font-medium text-brand"
              >
                {option.label}
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label={`Remove ${option.label}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    remove(option.value)
                  }}
                  className="rounded-pill transition-colors duration-100 hover:text-brand-hover"
                >
                  <IconX size={12} />
                </span>
              </span>
            ))
          )}
        </span>
        <IconSelector size={16} className="shrink-0 text-fg-tertiary" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 animate-fade-in rounded-md border border-border bg-surface shadow-modal">
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="Search…"
            className="h-9 w-full border-b border-border bg-transparent px-3 text-base text-fg-primary placeholder:text-fg-tertiary focus:outline-none"
          />
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-fg-tertiary">{emptyText}</p>
          ) : (
            <ul ref={listRef} role="listbox" aria-multiselectable className="max-h-64 overflow-auto py-1">
              {filtered.map((option, index) => {
                const checked = values.includes(option.value)
                return (
                  <li
                    key={option.value}
                    role="option"
                    aria-selected={checked}
                    data-highlighted={index === highlighted || undefined}
                    onMouseEnter={() => setHighlighted(index)}
                    onMouseDown={(event) => {
                      // Keep focus on the search input.
                      event.preventDefault()
                      toggle(option.value)
                    }}
                    className="flex cursor-pointer items-start gap-2 px-3 py-2 data-[highlighted]:bg-surface-raised"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors duration-100',
                        checked ? 'border-brand bg-brand text-white' : 'border-border-strong bg-surface'
                      )}
                    >
                      {checked && <IconCheck size={12} stroke={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base text-fg-primary">{option.label}</span>
                      {option.description && (
                        <span className="block truncate text-sm text-fg-secondary">
                          {option.description}
                        </span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
