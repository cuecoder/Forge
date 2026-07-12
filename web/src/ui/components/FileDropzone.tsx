import { useRef, useState } from 'react'
import { IconFile, IconUpload, IconX } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import type { ChangeEvent, DragEvent } from 'react'

export interface DropzoneFileRow {
  name: string
  /** Size in bytes. */
  size: number
  /** Upload progress 0–100; renders a progress bar while present and < 100. */
  progress?: number
  error?: string
  onRemove?: () => void
}

interface FileDropzoneProps {
  onFiles: (files: File[]) => void
  /** Selected/uploading files rendered as rows below the drop area. */
  files?: DropzoneFileRow[]
  accept?: string
  multiple?: boolean
  /** Caption under the main line, e.g. 'PDF, DOCX, or TXT up to 20 MB'. */
  hint?: string
  disabled?: boolean
  className?: string
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = -1
  do {
    value /= 1024
    unit += 1
  } while (value >= 1024 && unit < units.length - 1)
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`
}

export function FileDropzone({
  onFiles,
  files = [],
  accept,
  multiple = true,
  hint,
  disabled = false,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [dragging, setDragging] = useState(false)

  function onDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (disabled) return
    dragDepth.current += 1
    setDragging(true)
  }

  function onDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (disabled) return
    const dropped = Array.from(event.dataTransfer.files)
    if (dropped.length > 0) onFiles(multiple ? dropped : dropped.slice(0, 1))
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files ? Array.from(event.target.files) : []
    if (picked.length > 0) onFiles(picked)
    // Allow re-selecting the same file.
    event.target.value = ''
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(event) => {
          if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragEnter={onDragEnter}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center',
          'transition-colors duration-150 focus-visible:outline-none focus-visible:shadow-focus',
          dragging ? 'border-brand bg-brand-muted/40' : 'border-border-strong bg-surface',
          disabled && 'cursor-not-allowed opacity-60'
        )}
      >
        <IconUpload size={24} className={cn(dragging ? 'text-brand' : 'text-fg-tertiary')} />
        <p className="text-base text-fg-secondary">Drop files or click to browse</p>
        {hint && <p className="text-xs text-fg-tertiary">{hint}</p>}
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={onInputChange}
          tabIndex={-1}
          aria-hidden
        />
      </div>

      {files.length > 0 && (
        <ul className="flex flex-col gap-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex flex-col gap-1.5 rounded-md border border-border bg-surface px-3 py-2"
            >
              <div className="flex items-center gap-3">
                <IconFile size={16} className="shrink-0 text-fg-tertiary" />
                <span className="min-w-0 flex-1 truncate text-base text-fg-primary">
                  {file.name}
                </span>
                <span className="shrink-0 text-xs text-fg-tertiary">
                  {formatFileSize(file.size)}
                </span>
                {file.onRemove && (
                  <button
                    type="button"
                    onClick={file.onRemove}
                    aria-label={`Remove ${file.name}`}
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-fg-tertiary',
                      'transition-colors duration-100 hover:bg-surface-raised hover:text-fg-primary',
                      'focus-visible:outline-none focus-visible:shadow-focus'
                    )}
                  >
                    <IconX size={14} />
                  </button>
                )}
              </div>
              {file.error ? (
                <p className="text-xs text-danger">{file.error}</p>
              ) : (
                file.progress !== undefined &&
                file.progress < 100 && (
                  <div
                    role="progressbar"
                    aria-valuenow={Math.round(file.progress)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1 w-full overflow-hidden rounded-pill bg-surface-raised"
                  >
                    <div
                      className="h-full rounded-pill bg-brand transition-[width] duration-150"
                      style={{ width: `${Math.min(100, Math.max(0, file.progress))}%` }}
                    />
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
