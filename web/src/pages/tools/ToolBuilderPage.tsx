import { useParams } from 'react-router-dom'
import { IconTool } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ToolBuilderPage() {
  const { toolId } = useParams<{ toolId: string }>()
  const isEdit = Boolean(toolId)

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title={isEdit ? 'Edit tool' : 'New tool'}
        description="Define the request, inputs and authentication for this tool."
      />
      <EmptyState
        icon={<IconTool size={28} />}
        title="Tool builder"
        description="The configuration form for this tool will live here."
      />
    </div>
  )
}
