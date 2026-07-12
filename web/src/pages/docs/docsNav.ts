export interface DocNavItem {
  slug: string
  title: string
  external?: string
}

export interface DocNavGroup {
  label: string
  items: DocNavItem[]
}

// Mirrors the documentation table in README.md. "Architecture" is not a
// slug — it's the standalone marketing-styled doc at /architecture.html,
// kept byte-for-byte as its own file rather than folded into the gitbook.
export const DOCS_NAV: DocNavGroup[] = [
  {
    label: 'Start here',
    items: [
      { slug: 'getting-started', title: 'Getting Started' },
      { slug: 'architecture', title: 'Architecture', external: '/architecture.html' },
      { slug: 'self-hosting', title: 'Self-Hosting' },
    ],
  },
  {
    label: 'Guides',
    items: [
      { slug: 'tenancy', title: 'Tenancy' },
      { slug: 'rag', title: 'RAG' },
      { slug: 'agents', title: 'Agents' },
      { slug: 'tools', title: 'Tools' },
      { slug: 'llm-providers', title: 'LLM Providers' },
      { slug: 'widget-embed', title: 'Widget Embed' },
    ],
  },
  {
    label: 'Project',
    items: [{ slug: 'contributing', title: 'Contributing' }],
  },
]

export const DOCS_FLAT: DocNavItem[] = DOCS_NAV.flatMap((g) => g.items)

export function docTitle(slug: string): string {
  return DOCS_FLAT.find((d) => d.slug === slug)?.title ?? slug
}
