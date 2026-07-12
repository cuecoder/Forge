import { IconBook2, IconMessage, IconMessages, IconRobot } from '@tabler/icons-react'
import { StatCard } from '@/ui/components/StatCard'
import { formatNumber } from '@/lib/format'
import type { DashboardStats } from '@forge/contracts'

interface StatCardsRowProps {
  stats: DashboardStats
}

export function StatCardsRow({ stats }: StatCardsRowProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Agents"
        value={formatNumber(stats.agents)}
        icon={<IconRobot size={18} />}
      />
      <StatCard
        label="Conversations"
        value={formatNumber(stats.conversations)}
        icon={<IconMessages size={18} />}
      />
      <StatCard
        label="Documents indexed"
        value={formatNumber(stats.documentsReady)}
        icon={<IconBook2 size={18} />}
      />
      <StatCard
        label="Messages today"
        value={formatNumber(stats.messagesToday)}
        icon={<IconMessage size={18} />}
      />
    </div>
  )
}
