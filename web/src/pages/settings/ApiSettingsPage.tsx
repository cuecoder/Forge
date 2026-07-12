import { Link } from 'react-router-dom'
import { Card, CardBody, CardHeader } from '@/ui/components/Card'
import { CodeBlock } from '@/ui/components/CodeBlock'
import { SectionHeading } from '@/features/settings/SectionHeading'

export function ApiSettingsPage() {
  const origin = window.location.origin
  const embedSnippet = [
    '<script',
    `  src="${origin}/widget.js"`,
    '  data-agent-token="pub_…"',
    '  async',
    '></script>',
  ].join('\n')

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="API"
        description="Programmatic access and embed options for this workspace."
      />

      <Card>
        <CardHeader>
          <h3 className="text-md font-semibold text-fg-primary">API access</h3>
        </CardHeader>
        <CardBody className="flex flex-col gap-3">
          <CodeBlock code={`${origin}/api/v1`} />
          <p className="text-xs text-fg-secondary">
            All admin endpoints live under this base URL. See the API reference in the
            product docs for routes and authentication.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-md font-semibold text-fg-primary">Widget embed</h3>
        </CardHeader>
        <CardBody className="flex flex-col gap-3">
          <CodeBlock code={embedSnippet} language="html" />
          <p className="text-xs text-fg-secondary">
            Drop this snippet into any site to embed an agent as a chat bubble.{' '}
            <Link
              to="/agents"
              className="font-medium text-brand underline-offset-4 hover:underline"
            >
              Publish an agent to get a token
            </Link>
            .
          </p>
        </CardBody>
      </Card>
    </div>
  )
}
