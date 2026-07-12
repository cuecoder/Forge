import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IconLoader2 } from '@tabler/icons-react'
import { useState } from 'react'
import type { DataSource } from '@forge/contracts'
import { dataSourcesApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Card } from '@/ui/components/Card'
import { FileDropzone, type DropzoneFileRow } from '@/ui/components/FileDropzone'
import { useToast } from '@/ui/components/Toast'

const ACCEPT = '.pdf,.docx,.html,.txt,.md,.json'

interface UploadRow {
  name: string
  size: number
  error?: string
}

interface UploadPanelProps {
  kbId: string
  /** Existing sources for the knowledge base, used to reuse the upload source. */
  sources: DataSource[]
}

export function UploadPanel({ kbId, sources }: UploadPanelProps) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [rows, setRows] = useState<UploadRow[]>([])

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      const existing = sources.find((source) => source.type === 'upload')
      const source =
        existing ??
        (await dataSourcesApi.create(kbId, {
          name: 'Uploads',
          config: { type: 'upload' },
        }))
      return dataSourcesApi.upload(source.id, files)
    },
    meta: { silentError: true },
    onSuccess: (result, files) => {
      const received = result.documents.length
      toast(
        received === files.length
          ? `Uploaded ${received} ${received === 1 ? 'file' : 'files'}`
          : `Uploaded ${received} of ${files.length} files`,
        'success'
      )
      setRows([])
      void queryClient.invalidateQueries({ queryKey: qk.kb.root })
    },
    onError: (error) => {
      toast(error.message || 'Upload failed', 'error')
      setRows((prev) => prev.map((row) => ({ ...row, error: 'Upload failed' })))
    },
  })

  function handleFiles(files: File[]) {
    if (uploadMutation.isPending || files.length === 0) return
    setRows(files.map((file) => ({ name: file.name, size: file.size })))
    uploadMutation.mutate(files)
  }

  const dropzoneFiles: DropzoneFileRow[] = rows.map((row, index) => ({
    name: row.name,
    size: row.size,
    error: row.error,
    onRemove: uploadMutation.isPending
      ? undefined
      : () => setRows((prev) => prev.filter((_, i) => i !== index)),
  }))

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-md font-semibold text-fg-primary">Upload files</h3>
        <p className="text-sm text-fg-secondary">
          Add documents straight from your computer.
        </p>
      </div>
      <FileDropzone
        onFiles={handleFiles}
        files={dropzoneFiles}
        accept={ACCEPT}
        hint="PDF, DOCX, HTML, TXT, MD, or JSON"
        disabled={uploadMutation.isPending}
      />
      {uploadMutation.isPending && (
        <p className="flex items-center gap-2 text-sm text-fg-secondary">
          <IconLoader2 size={14} className="shrink-0 animate-pulse text-brand" />
          Uploading {rows.length} {rows.length === 1 ? 'file' : 'files'}&hellip;
        </p>
      )}
    </Card>
  )
}
