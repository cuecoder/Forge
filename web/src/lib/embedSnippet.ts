export interface EmbedSnippetOptions {
  /** Public agent token, or a masked placeholder such as `pub_abc123…`. */
  token: string
  /** Origin serving the widget bundle, e.g. `https://forge.example.com`. */
  apiOrigin: string
}

/**
 * Builds the `<script>` tag a host site pastes to embed the chat widget.
 * Mirrors the format documented in docs/widget-embed.md.
 */
export function buildEmbedSnippet({ token, apiOrigin }: EmbedSnippetOptions): string {
  return [
    '<script',
    `  src="${apiOrigin}/widget.js"`,
    `  data-agent-token="${token}"`,
    '  defer',
    '></script>',
  ].join('\n')
}
