import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import type { KnowledgeBase } from '@forge/contracts'
import { knowledgeApi } from '@/api/endpoints'
import { ApiError } from '@/api/errors'
import { qk } from '@/api/queryKeys'
import { Button } from '@/ui/components/Button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/ui/components/Collapsible'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from '@/ui/components/Dialog'
import { Input, Textarea } from '@/ui/components/Input'
import { useToast } from '@/ui/components/Toast'

const kbFormSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
  chunkSize: z
    .number('Chunk size must be a number')
    .int('Chunk size must be a whole number')
    .min(200, 'Chunk size must be at least 200')
    .max(4000, 'Chunk size must be at most 4,000'),
  chunkOverlap: z
    .number('Chunk overlap must be a number')
    .int('Chunk overlap must be a whole number')
    .min(0, 'Chunk overlap cannot be negative')
    .max(500, 'Chunk overlap must be at most 500'),
})

type KbFormValues = z.infer<typeof kbFormSchema>

const FORM_FIELDS = ['name', 'description', 'chunkSize', 'chunkOverlap'] as const

function defaultsFor(kb?: KnowledgeBase): KbFormValues {
  return {
    name: kb?.name ?? '',
    description: kb?.description ?? '',
    chunkSize: kb?.chunkSize ?? 1000,
    chunkOverlap: kb?.chunkOverlap ?? 150,
  }
}

interface CreateKbDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When provided, the dialog edits this knowledge base instead of creating one. */
  kb?: KnowledgeBase
}

export function CreateKbDialog({ open, onOpenChange, kb }: CreateKbDialogProps) {
  const isEdit = kb !== undefined
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<KbFormValues>({
    resolver: zodResolver(kbFormSchema),
    defaultValues: defaultsFor(kb),
  })

  useEffect(() => {
    if (open) reset(defaultsFor(kb))
  }, [open, kb, reset])

  const mutation = useMutation({
    mutationFn: (values: KbFormValues) => {
      const body = {
        name: values.name.trim(),
        description: values.description?.trim() || undefined,
        chunkSize: values.chunkSize,
        chunkOverlap: values.chunkOverlap,
      }
      return isEdit ? knowledgeApi.update(kb.id, body) : knowledgeApi.create(body)
    },
    meta: { silentError: true },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: qk.kb.root })
      onOpenChange(false)
      if (isEdit) {
        toast('Knowledge base updated', 'success')
      } else {
        toast('Knowledge base created', 'success')
        navigate(`/knowledge/${saved.id}`)
      }
    },
    onError: (error) => {
      let applied = false
      if (error instanceof ApiError && error.details) {
        for (const [field, messages] of Object.entries(error.details)) {
          if (
            (FORM_FIELDS as readonly string[]).includes(field) &&
            messages.length > 0
          ) {
            setError(field as (typeof FORM_FIELDS)[number], {
              type: 'server',
              message: messages[0],
            })
            applied = true
          }
        }
      }
      if (!applied) toast(error.message || 'Something went wrong', 'error')
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title={isEdit ? 'Edit knowledge base' : 'New knowledge base'}
          description={
            isEdit
              ? 'Update the name, description, or chunking settings.'
              : 'Documents added here are chunked, embedded, and made searchable by your agents.'
          }
        />
        <form
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          className="flex flex-col gap-4 pt-5"
        >
          <Input
            id="kb-name"
            label="Name"
            placeholder="Product docs"
            autoFocus
            error={errors.name?.message}
            {...register('name')}
          />
          <Textarea
            id="kb-description"
            label="Description"
            placeholder="What lives in this knowledge base?"
            rows={3}
            className="min-h-[72px]"
            error={errors.description?.message}
            {...register('description')}
          />
          <Collapsible>
            <CollapsibleTrigger type="button" className="py-1 text-sm">
              Advanced settings
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="grid grid-cols-2 gap-4 pt-3">
                <Input
                  id="kb-chunk-size"
                  label="Chunk size"
                  type="number"
                  min={200}
                  max={4000}
                  error={errors.chunkSize?.message}
                  {...register('chunkSize', { valueAsNumber: true })}
                />
                <Input
                  id="kb-chunk-overlap"
                  label="Chunk overlap"
                  type="number"
                  min={0}
                  max={500}
                  error={errors.chunkOverlap?.message}
                  {...register('chunkOverlap', { valueAsNumber: true })}
                />
              </div>
              <p className="pt-2 text-xs text-fg-tertiary">
                Characters per chunk and the overlap shared between neighboring
                chunks. Applies to documents ingested from now on.
              </p>
            </CollapsibleContent>
          </Collapsible>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {isEdit ? 'Save changes' : 'Create knowledge base'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
