import { IconRocket } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function SetupWizardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Set up your workspace"
        description="Create the first admin account and name your workspace."
      />
      <EmptyState
        icon={<IconRocket size={28} />}
        title="Setup wizard"
        description="The guided first-run setup will live here."
      />
    </div>
  )
}
