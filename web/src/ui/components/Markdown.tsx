import { isValidElement } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'
import { CodeBlock } from './CodeBlock'
import type { Components } from 'react-markdown'
import type { ReactNode } from 'react'

function extractText(node: ReactNode): string {
  if (typeof node === 'string') return node
  if (typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (isValidElement(node)) {
    return extractText((node.props as { children?: ReactNode }).children)
  }
  return ''
}

const components: Components = {
  p: ({ node: _node, ...props }) => <p className="my-2" {...props} />,
  h1: ({ node: _node, ...props }) => (
    <h1 className="mb-2 mt-5 text-xl font-semibold first:mt-0" {...props} />
  ),
  h2: ({ node: _node, ...props }) => (
    <h2 className="mb-2 mt-4 text-lg font-semibold first:mt-0" {...props} />
  ),
  h3: ({ node: _node, ...props }) => (
    <h3 className="mb-1.5 mt-3 text-md font-semibold first:mt-0" {...props} />
  ),
  h4: ({ node: _node, ...props }) => (
    <h4 className="mb-1 mt-3 text-base font-semibold first:mt-0" {...props} />
  ),
  h5: ({ node: _node, ...props }) => (
    <h5 className="mb-1 mt-3 text-base font-semibold first:mt-0" {...props} />
  ),
  h6: ({ node: _node, ...props }) => (
    <h6 className="mb-1 mt-3 text-sm font-semibold first:mt-0" {...props} />
  ),
  ul: ({ node: _node, ...props }) => <ul className="my-2 list-disc pl-5" {...props} />,
  ol: ({ node: _node, ...props }) => <ol className="my-2 list-decimal pl-5" {...props} />,
  li: ({ node: _node, ...props }) => <li className="my-0.5" {...props} />,
  a: ({ node: _node, ...props }) => (
    <a
      className="text-brand hover:underline"
      target="_blank"
      rel="noreferrer noopener"
      {...props}
    />
  ),
  blockquote: ({ node: _node, ...props }) => (
    <blockquote className="my-2 border-l-2 border-border-strong pl-3 text-fg-secondary" {...props} />
  ),
  hr: ({ node: _node, ...props }) => <hr className="my-4 border-border" {...props} />,
  strong: ({ node: _node, ...props }) => <strong className="font-semibold" {...props} />,
  code: ({ node: _node, className, ...props }) => {
    // Fenced code carries a `language-*` class and is handled by the `pre`
    // renderer below; leave it untouched so the language can be read there.
    if (className && /language-/.test(className)) {
      return <code className={className} {...props} />
    }
    return (
      <code
        className={cn('rounded-sm bg-surface-raised px-1 py-0.5 font-mono text-sm', className)}
        {...props}
      />
    )
  },
  pre: ({ node: _node, children }) => {
    let language: string | undefined
    if (isValidElement(children)) {
      const childClass = (children.props as { className?: string }).className
      const match = childClass ? /language-([\w-]+)/.exec(childClass) : null
      if (match) language = match[1]
    }
    return (
      <div className="my-3">
        <CodeBlock code={extractText(children).replace(/\n$/, '')} language={language} />
      </div>
    )
  },
  table: ({ node: _node, ...props }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse border border-border text-sm" {...props} />
    </div>
  ),
  th: ({ node: _node, ...props }) => (
    <th
      className="border border-border bg-surface-sidebar px-3 py-1.5 text-left font-medium text-fg-secondary"
      {...props}
    />
  ),
  td: ({ node: _node, ...props }) => (
    <td className="border border-border px-3 py-1.5" {...props} />
  ),
}

interface MarkdownProps {
  children: string
  className?: string
}

export function Markdown({ children, className }: MarkdownProps) {
  return (
    <div className={cn('text-md leading-relaxed text-fg-primary', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
