import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Markdown } from '@/ui/components/Markdown'
import { docTitle } from './docsNav'

// Doc source files link to each other as `./slug.md` (or `../CONTRIBUTING.md`)
// since they're also read directly on GitHub. Rewrite those to in-app routes
// so cross-links work inside the gitbook viewer.
function rewriteDocLinks(markdown: string): string {
  return markdown.replace(
    /\]\((?:\.\.?\/)?([\w-]+)\.md(#[\w-]+)?\)/gi,
    (_match, name: string, anchor = '') => {
      const slug = name.toLowerCase()
      if (slug === 'architecture') return `](/architecture.html${anchor})`
      return `](/docs/${slug}${anchor})`
    },
  )
}

export function DocsPage() {
  const { slug = '' } = useParams()
  const [content, setContent] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let cancelled = false
    setContent(null)
    setNotFound(false)

    fetch(`/docs-content/${slug}.md`)
      .then((res) => {
        if (!res.ok) throw new Error('not found')
        return res.text()
      })
      .then((text) => {
        if (!cancelled) setContent(rewriteDocLinks(text))
      })
      .catch(() => {
        if (!cancelled) setNotFound(true)
      })

    return () => {
      cancelled = true
    }
  }, [slug])

  useEffect(() => {
    document.title = `${docTitle(slug)} — Forge Docs`
  }, [slug])

  if (notFound) {
    return (
      <div className="py-12 text-center text-fg-secondary">
        <p className="text-lg font-semibold text-fg-primary">Page not found</p>
        <p className="mt-2 text-sm">This doc doesn&apos;t exist yet.</p>
      </div>
    )
  }

  if (content === null) {
    return (
      <div className="space-y-3 py-4">
        <div className="skeleton h-8 w-2/3 rounded-md" />
        <div className="skeleton h-4 w-full rounded-md" />
        <div className="skeleton h-4 w-5/6 rounded-md" />
        <div className="skeleton h-4 w-4/6 rounded-md" />
      </div>
    )
  }

  return <Markdown className="text-base leading-relaxed [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:text-xl">{content}</Markdown>
}
