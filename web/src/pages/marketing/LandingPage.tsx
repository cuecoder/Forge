import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  IconBolt,
  IconRobot,
  IconBook2,
  IconTool,
  IconMessages,
  IconWorld,
  IconLock,
  IconSparkles,
  IconCheck,
  IconLayoutGrid,
} from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { Button } from '@/ui/components/Button'

interface LinkItem {
  label: string
  href?: string
  to?: string
}

const NAV: LinkItem[] = [
  { label: 'Product', href: '#product' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how' },
  { label: 'Docs', to: '/docs' },
]

const GITHUB_URL = 'https://github.com/cuecoder/forge'

const FOOTER_LINKS: LinkItem[] = [
  { label: 'Documentation', to: '/docs' },
  { label: 'Architecture', href: '/architecture.html' },
  { label: 'Self-hosting', to: '/docs/self-hosting' },
  { label: 'GitHub', href: GITHUB_URL },
]

const PLATFORM_TABS = ['Agents', 'Knowledge', 'Tools', 'Conversations', 'Widget']

const FEATURED = [
  { icon: IconRobot, title: 'Agent builder', body: 'System prompt, model, retrieval, and typed tools — publish behind a token in minutes.' },
  { icon: IconBook2, title: 'RAG knowledge', body: 'Upload docs or crawl a site. Extract, chunk, embed into pgvector.' },
  { icon: IconTool, title: 'Dynamic tools', body: 'Any REST API becomes a typed tool with an SSRF-guarded executor.' },
  { icon: IconMessages, title: 'Embeddable widget', body: '~11 KB chat widget with streamed replies and visible tool calls.' },
]

const FEATURES = [
  { icon: IconRobot, title: 'Agent builder', body: 'Compose agents from a system prompt, a model, retrieval, and typed tools. Ship them behind a public token in minutes.' },
  { icon: IconBook2, title: 'RAG knowledge bases', body: 'Upload docs or crawl a site. Forge extracts, chunks, embeds into pgvector, and grounds every reply with citations.' },
  { icon: IconTool, title: 'Dynamic tools', body: 'Turn any REST API into a typed tool with an SSRF-guarded executor, or instantiate one from the connector catalog.' },
  { icon: IconMessages, title: 'Embeddable widget', body: 'Drop an ~11 KB chat widget on any site. Per-agent allowed origins, rate limits, and streamed replies with tool calls.' },
  { icon: IconWorld, title: 'Database per tenant', body: 'Hard isolation: every tenant gets its own provisioned Postgres. Auto-migrated, pooled, and backed up independently.' },
  { icon: IconLayoutGrid, title: 'Observability', body: 'Watch ingestion status, conversations, tool invocations, and token usage across every agent from one console.' },
]

const STEPS = [
  { n: '01', title: 'Ingest knowledge', body: 'Create a knowledge base, upload files or crawl a URL. Extract → chunk → embed → store.' },
  { n: '02', title: 'Build an agent', body: 'Pick a model and prompt, attach knowledge bases and tools, set retrieval top-k.' },
  { n: '03', title: 'Publish & embed', body: 'Mint a public token, set allowed origins, paste the generated snippet onto any site.' },
]

const STATS = [
  { value: '~11 KB', label: 'Embeddable widget, gzipped' },
  { value: '1 DB', label: 'Per tenant — hard isolation' },
  { value: '4', label: 'LLM providers, pluggable' },
  { value: '100%', label: 'Self-hosted, your keys' },
]

function LogoMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand">
        <IconBolt size={18} className="text-white" stroke={2.4} />
      </span>
      <span className={cn('text-lg font-semibold tracking-tight', inverse ? 'text-dark-text' : 'text-fg-primary')}>
        Forge
      </span>
    </span>
  )
}

function ProductMock() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-mock">
      <div className="flex items-center gap-2 border-b border-border bg-surface-page px-4 py-3">
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-brand">
          <IconBolt size={11} className="text-white" stroke={2.6} />
        </span>
        <span className="text-xs font-semibold text-fg-primary">forge</span>
        <span className="mx-1 h-4 w-px bg-border" />
        <span className="font-mono text-xs text-fg-tertiary">support-agent</span>
      </div>
      <div className="grid gap-0 sm:grid-cols-[188px_1fr]">
        <div className="hidden flex-col gap-1 border-r border-border bg-surface-page p-3 sm:flex">
          {[
            { icon: IconLayoutGrid, label: 'Dashboard' },
            { icon: IconRobot, label: 'Agents', active: true },
            { icon: IconBook2, label: 'Knowledge' },
            { icon: IconTool, label: 'Tools' },
            { icon: IconMessages, label: 'Conversations' },
          ].map((it) => (
            <span
              key={it.label}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm',
                it.active ? 'bg-brand-muted text-fg-primary' : 'text-fg-secondary',
              )}
            >
              <it.icon size={16} className={it.active ? 'text-brand' : ''} />
              {it.label}
            </span>
          ))}
        </div>
        <div className="space-y-4 p-5 text-left">
          <div className="max-w-[80%] rounded-xl rounded-tl-sm bg-surface-raised px-4 py-2.5 text-sm text-fg-primary">
            How do I rotate my API key?
          </div>
          <div className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm border border-border bg-surface px-4 py-2.5 text-sm text-fg-primary">
            Open Settings → API, choose the key, and hit Rotate. The old key
            stays valid for 24h.
            <span className="mt-2 flex items-center gap-1.5 text-xs text-fg-tertiary">
              <IconBook2 size={13} className="text-brand" />
              cited · docs/api-keys.md
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-fg-tertiary">
            <span className="inline-flex items-center gap-1 rounded-pill bg-ai-gen-bg px-2 py-0.5 text-ai-gen">
              <IconSparkles size={12} /> AI generated
            </span>
            <span className="font-mono">tool: search_docs · 240ms</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function LandingPage() {
  const [tab, setTab] = useState(PLATFORM_TABS[0])

  return (
    <div className="min-h-screen bg-surface-page font-display text-fg-primary antialiased">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface-page/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link to="/">
            <LogoMark />
          </Link>
          <nav className="hidden items-center gap-8 md:flex">
            {NAV.map((n) =>
              n.to ? (
                <Link key={n.label} to={n.to} className="text-sm font-medium text-fg-secondary transition-colors hover:text-fg-primary">
                  {n.label}
                </Link>
              ) : (
                <a key={n.label} href={n.href} className="text-sm font-medium text-fg-secondary transition-colors hover:text-fg-primary">
                  {n.label}
                </a>
              ),
            )}
          </nav>
          <div className="flex items-center gap-3">
            <Link to="/login" className="hidden text-sm font-medium text-fg-secondary transition-colors hover:text-fg-primary sm:inline">
              Log in
            </Link>
            <Link to="/register">
              <Button variant="brand" size="md">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero — light, matches the real site: navy headline, one lava word, rect CTA */}
      <section id="product" className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 lava-glow" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 md:grid-cols-2 md:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-pill border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-fg-secondary">
              <IconSparkles size={14} className="text-brand" />
              Self-hosted agent platform · open source
            </span>

            <h1 className="mt-6 text-4xl font-bold leading-[1.06] tracking-tight text-fg-primary md:text-4xl">
              The <span className="text-brand">agent platform</span> your data deserves
            </h1>

            <p className="mt-5 max-w-md text-lg text-fg-secondary">
              Forge is a multi-tenant RAG platform for shipping grounded,
              tool-using agents — with per-tenant databases, an embeddable
              chat widget, and no data leaving your infrastructure.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/register">
                <Button variant="brand" size="lg">Explore the product</Button>
              </Link>
              <a href="#how">
                <Button
                  size="lg"
                  className="border-0 bg-dark-bg text-white hover:bg-dark-surface"
                >
                  See how it works
                </Button>
              </a>
            </div>

            <p className="mt-5 text-xs text-fg-tertiary">
              Runs offline with a fake provider · Apache-2.0 · Postgres + Redis
            </p>
          </div>

          <div className="relative">
            <div className="pointer-events-none absolute -inset-8 grid-texture opacity-60" />
            <div className="relative">
              <ProductMock />
            </div>
          </div>
        </div>
      </section>

      {/* Dark platform band */}
      <section className="dark-band relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="text-center">
            <span className="text-xs font-semibold uppercase tracking-widest text-dark-accent">
              The Forge platform
            </span>
            <h2 className="mx-auto mt-3 max-w-2xl text-3xl font-bold tracking-tight md:text-4xl">
              Build and run agents on your own data
            </h2>
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
            {PLATFORM_TABS.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  'rounded-pill px-4 py-2 text-sm font-medium transition-colors',
                  tab === t ? 'bg-white text-fg-primary' : 'text-dark-text-2 hover:text-white',
                )}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="mt-6 rounded-2xl border border-dark-border bg-dark-surface p-8">
            <p className="text-sm text-dark-text-2">Currently viewing</p>
            <h3 className="mt-1 text-xl font-semibold text-white">{tab}</h3>
            <p className="mt-2 max-w-xl text-sm text-dark-text-2">
              Every module in Forge — knowledge, tools, conversations, and the
              embeddable widget — is driven by the same agent and shares one
              tenant database.
            </p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURED.map((f) => (
              <div key={f.title} className="rounded-2xl border border-dark-border bg-dark-surface p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-dark-accent">
                  <f.icon size={20} stroke={1.8} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-white">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-dark-text-2">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features — light */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <span className="text-sm font-semibold text-brand">Everything in one console</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">
            A workbench for the whole agent lifecycle
          </h2>
          <p className="mt-4 text-lg text-fg-secondary">
            From ingestion to a published widget — build, test, and run
            production agents without stitching five tools together.
          </p>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-border bg-surface p-6 shadow-card transition-shadow hover:shadow-card-hover">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-muted text-brand">
                <f.icon size={22} stroke={1.8} />
              </span>
              <h3 className="mt-5 text-base font-semibold text-fg-primary">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-secondary">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works — light */}
      <section id="how" className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="max-w-2xl">
            <span className="text-sm font-semibold text-brand">Three steps</span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">From clone to chatting</h2>
          </div>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border border-border bg-surface-page p-7">
                <span className="font-mono text-sm text-brand">{s.n}</span>
                <h3 className="mt-4 text-lg font-semibold text-fg-primary">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-secondary">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats — dark band */}
      <section className="dark-band">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-dark-border bg-dark-border lg:grid-cols-4">
            {STATS.map((s) => (
              <div key={s.label} className="bg-dark-bg p-8 text-center">
                <div className="text-3xl font-bold text-dark-accent">{s.value}</div>
                <div className="mt-2 text-sm text-dark-text-2">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA — light */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="rounded-2xl border border-border bg-surface px-8 py-16 text-center shadow-card">
          <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight md:text-4xl">
            Ship your first agent today.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-fg-secondary">
            Self-host in minutes with Docker Compose. Bring your own model
            keys — or run entirely offline to try it.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/register">
              <Button variant="brand" size="lg">Get started free</Button>
            </Link>
            <Link to="/docs">
              <Button variant="ghost" size="lg">Read the docs</Button>
            </Link>
          </div>
          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-fg-secondary">
            {['No vendor lock-in', 'Your data, your infra', 'Apache-2.0'].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <IconCheck size={16} className="text-success" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Footer */}
      <footer id="docs" className="border-t border-border bg-surface-page">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-10 sm:flex-row">
          <LogoMark />
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-fg-secondary">
            {FOOTER_LINKS.map((l) =>
              l.to ? (
                <Link key={l.label} to={l.to} className="transition-colors hover:text-fg-primary">
                  {l.label}
                </Link>
              ) : (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="transition-colors hover:text-fg-primary"
                >
                  {l.label}
                </a>
              ),
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
            <IconLock size={13} /> Self-hosted · Apache-2.0
          </span>
        </div>
      </footer>
    </div>
  )
}
