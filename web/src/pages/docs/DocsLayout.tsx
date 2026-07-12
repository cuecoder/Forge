import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { IconBolt, IconBrandGithub, IconArrowLeft, IconArrowRight } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { DOCS_NAV, DOCS_FLAT } from './docsNav'

const GITHUB_URL = 'https://github.com/cuecoder/forge'

export function DocsLayout() {
  const { slug = '' } = useParams()
  const index = DOCS_FLAT.findIndex((d) => d.slug === slug)
  const prev = index > 0 ? DOCS_FLAT[index - 1] : undefined
  const next = index >= 0 && index < DOCS_FLAT.length - 1 ? DOCS_FLAT[index + 1] : undefined

  return (
    <div className="flex min-h-screen flex-col bg-surface-page font-display text-fg-primary">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface-page/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand">
              <IconBolt size={15} className="text-white" stroke={2.6} />
            </span>
            <span className="text-base font-semibold tracking-tight">Forge</span>
            <span className="ml-1 rounded-md border border-border px-1.5 py-0.5 text-xs font-medium text-fg-tertiary">
              docs
            </span>
          </Link>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-fg-secondary transition-colors hover:text-fg-primary"
          >
            <IconBrandGithub size={16} />
            GitHub
          </a>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1240px] flex-1 items-start gap-10 px-6 py-8">
        {/* Sidebar nav */}
        <nav className="sticky top-24 hidden w-56 shrink-0 md:block">
          {DOCS_NAV.map((group) => (
            <div key={group.label} className="mb-6">
              <div className="mb-2 px-2 text-xs font-semibold uppercase tracking-widest text-fg-tertiary">
                {group.label}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) =>
                  item.external ? (
                    <li key={item.slug}>
                      <a
                        href={item.external}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="block rounded-md px-2 py-1.5 text-sm text-fg-secondary transition-colors hover:bg-surface-raised hover:text-fg-primary"
                      >
                        {item.title}
                      </a>
                    </li>
                  ) : (
                    <li key={item.slug}>
                      <NavLink
                        to={`/docs/${item.slug}`}
                        className={({ isActive }) =>
                          cn(
                            'block rounded-md px-2 py-1.5 text-sm transition-colors',
                            isActive
                              ? 'bg-brand-muted font-medium text-brand'
                              : 'text-fg-secondary hover:bg-surface-raised hover:text-fg-primary',
                          )
                        }
                      >
                        {item.title}
                      </NavLink>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </nav>

        {/* Content */}
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[720px]">
            <Outlet />

            {(prev ?? next) && (
              <div className="mt-12 flex items-center justify-between gap-4 border-t border-border pt-6">
                {prev ? (
                  <Link
                    to={`/docs/${prev.slug}`}
                    className="group flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm text-fg-secondary transition-colors hover:border-border-strong hover:text-fg-primary"
                  >
                    <IconArrowLeft size={15} />
                    <span>
                      <span className="block text-xs text-fg-tertiary">Previous</span>
                      {prev.title}
                    </span>
                  </Link>
                ) : (
                  <span />
                )}
                {next && (
                  <Link
                    to={`/docs/${next.slug}`}
                    className="group ml-auto flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-right text-sm text-fg-secondary transition-colors hover:border-border-strong hover:text-fg-primary"
                  >
                    <span>
                      <span className="block text-xs text-fg-tertiary">Next</span>
                      {next.title}
                    </span>
                    <IconArrowRight size={15} />
                  </Link>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
