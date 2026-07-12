import { useQuery } from '@tanstack/react-query'
import { dashboardApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { GettingStartedCard } from '@/features/dashboard/GettingStartedCard'
import { RecentConversationsCard } from '@/features/dashboard/RecentConversationsCard'
import { StatCardsRow } from '@/features/dashboard/StatCardsRow'
import { cn } from '@/lib/utils'
import { AreaChartCard } from '@/ui/components/Chart'
import { PageHeader } from '@/ui/components/PageHeader'
import { Skeleton } from '@/ui/components/Skeleton'

const dayFormatter = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })

/** "2026-07-11" → "Jul 11", parsed as a local calendar date. */
function formatDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return dayFormatter.format(new Date(year, month - 1, day))
}

function DashboardSkeleton() {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-lg" />
    </>
  )
}

export function DashboardPage() {
  const { data: stats } = useQuery({
    queryKey: qk.dashboard.stats,
    queryFn: dashboardApi.stats,
  })

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader title="Dashboard" description="Overview of your agents and activity" />

      {!stats ? (
        <DashboardSkeleton />
      ) : (
        <>
          <StatCardsRow stats={stats} />

          <AreaChartCard
            title="Runs — last 30 days"
            data={stats.runsByDay.map((entry) => ({
              date: formatDay(entry.date),
              value: entry.runs,
            }))}
            valueLabel="runs"
          />

          <div
            className={cn(
              'grid grid-cols-1 items-start gap-6',
              stats.agents === 0 && 'lg:grid-cols-[2fr_1fr]'
            )}
          >
            <RecentConversationsCard conversations={stats.recentConversations} />
            {stats.agents === 0 && <GettingStartedCard />}
          </div>
        </>
      )}
    </div>
  )
}
