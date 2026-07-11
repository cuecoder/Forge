import { IconBook2, IconChevronRight, IconRobot, IconTool } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { Card, CardHeader } from '@/ui/components/Card'
import type { ReactNode } from 'react'

interface ChecklistStep {
  label: string
  description: string
  to: string
  icon: ReactNode
}

const steps: ChecklistStep[] = [
  {
    label: 'Create a knowledge base',
    description: 'Add documents your agents can search.',
    to: '/knowledge',
    icon: <IconBook2 size={16} />,
  },
  {
    label: 'Create an agent',
    description: 'Set up instructions, model, and knowledge.',
    to: '/agents/new',
    icon: <IconRobot size={16} />,
  },
  {
    label: 'Add a tool',
    description: 'Let agents call APIs and take actions.',
    to: '/tools/new',
    icon: <IconTool size={16} />,
  },
]

export function GettingStartedCard() {
  return (
    <Card className="h-fit">
      <CardHeader className="flex-col items-stretch gap-1">
        <h2 className="text-md font-semibold text-fg-primary">Get started</h2>
        <p className="text-sm text-fg-secondary">
          A few steps to get your first agent running.
        </p>
      </CardHeader>
      <ul className="-mx-3 flex flex-col">
        {steps.map((step) => (
          <li key={step.to}>
            <Link
              to={step.to}
              className="flex items-center gap-3 rounded-md px-3 py-3 transition-colors duration-100 hover:bg-surface-raised focus-visible:outline-none focus-visible:shadow-focus"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-raised text-fg-secondary">
                {step.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium text-fg-primary">{step.label}</span>
                <span className="truncate text-xs text-fg-tertiary">{step.description}</span>
              </span>
              <IconChevronRight size={16} className="shrink-0 text-fg-tertiary" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
