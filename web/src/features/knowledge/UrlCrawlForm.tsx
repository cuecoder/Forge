import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { dataSourcesApi } from '@/api/endpoints'
import { ApiError } from '@/api/errors'
import { qk } from '@/api/queryKeys'
import { Button } from '@/ui/components/Button'
import { Card } from '@/ui/components/Card'
import { Input } from '@/ui/components/Input'
import { useToast } from '@/ui/components/Toast'

const crawlFormSchema = z.object({
  rootUrl: z.url('Enter a valid URL, including https://'),
  maxDepth: z
    .number('Enter a depth from 0 to 5')
    .int('Depth must be a whole number')
    .min(0, 'Depth must be at least 0')
    .max(5, 'Depth must be at most 5'),
  maxPages: z
    .number('Enter a page limit from 1 to 500')
    .int('Page limit must be a whole number')
    .min(1, 'Page limit must be at least 1')
    .max(500, 'Page limit must be at most 500'),
  includePatterns: z.string().optional(),
  excludePatterns: z.string().optional(),
})

type CrawlFormValues = z.infer<typeof crawlFormSchema>

const FORM_FIELDS = [
  'rootUrl',
  'maxDepth',
  'maxPages',
  'includePatterns',
  'excludePatterns',
] as const

const DEFAULT_VALUES: CrawlFormValues = {
  rootUrl: '',
  maxDepth: 2,
  maxPages: 50,
  includePatterns: '',
  excludePatterns: '',
}

function splitPatterns(raw?: string): string[] | undefined {
  const patterns = (raw ?? '')
    .split(',')
    .map((pattern) => pattern.trim())
    .filter(Boolean)
  return patterns.length > 0 ? patterns : undefined
}

function nameFor(rootUrl: string): string {
  try {
    return new URL(rootUrl).hostname
  } catch {
    return rootUrl
  }
}

interface UrlCrawlFormProps {
  kbId: string
}

export function UrlCrawlForm({ kbId }: UrlCrawlFormProps) {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CrawlFormValues>({
    resolver: zodResolver(crawlFormSchema),
    defaultValues: DEFAULT_VALUES,
  })

  const mutation = useMutation({
    mutationFn: async (values: CrawlFormValues) => {
      const source = await dataSourcesApi.create(kbId, {
        name: nameFor(values.rootUrl),
        config: {
          type: 'url_crawl',
          rootUrl: values.rootUrl,
          maxDepth: values.maxDepth,
          maxPages: values.maxPages,
          includePatterns: splitPatterns(values.includePatterns),
          excludePatterns: splitPatterns(values.excludePatterns),
        },
      })
      await dataSourcesApi.sync(source.id)
      return source
    },
    meta: { silentError: true },
    onSuccess: () => {
      toast('Crawl started', 'success')
      reset(DEFAULT_VALUES)
      void queryClient.invalidateQueries({ queryKey: qk.kb.root })
    },
    onError: (error) => {
      let applied = false
      if (error instanceof ApiError && error.details) {
        for (const [field, messages] of Object.entries(error.details)) {
          const name = field.replace(/^config\./, '')
          if ((FORM_FIELDS as readonly string[]).includes(name) && messages.length > 0) {
            setError(name as (typeof FORM_FIELDS)[number], {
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
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-md font-semibold text-fg-primary">Crawl a website</h3>
        <p className="text-sm text-fg-secondary">
          Fetch pages from a site and keep them searchable.
        </p>
      </div>
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="flex flex-col gap-4"
        noValidate
      >
        <Input
          id="crawl-root-url"
          label="Root URL"
          type="url"
          placeholder="https://docs.example.com"
          error={errors.rootUrl?.message}
          {...register('rootUrl')}
        />
        <div className="grid grid-cols-2 gap-4">
          <Input
            id="crawl-max-depth"
            label="Max depth"
            type="number"
            min={0}
            max={5}
            error={errors.maxDepth?.message}
            {...register('maxDepth', { valueAsNumber: true })}
          />
          <Input
            id="crawl-max-pages"
            label="Max pages"
            type="number"
            min={1}
            max={500}
            error={errors.maxPages?.message}
            {...register('maxPages', { valueAsNumber: true })}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input
            id="crawl-include-patterns"
            label="Include patterns"
            placeholder="/docs, /guides"
            error={errors.includePatterns?.message}
            {...register('includePatterns')}
          />
          <Input
            id="crawl-exclude-patterns"
            label="Exclude patterns"
            placeholder="/blog, /changelog"
            error={errors.excludePatterns?.message}
            {...register('excludePatterns')}
          />
        </div>
        <p className="text-xs text-fg-tertiary">
          Comma-separated path patterns. Leave empty to crawl every page under the
          root URL.
        </p>
        <div className="flex justify-end">
          <Button type="submit" loading={mutation.isPending}>
            Start crawl
          </Button>
        </div>
      </form>
    </Card>
  )
}
