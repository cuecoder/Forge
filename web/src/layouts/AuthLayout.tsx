import { Outlet } from 'react-router-dom'
import { IconBolt } from '@tabler/icons-react'

export function AuthLayout() {
  return (
    <div className="flex min-h-screen">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-[55%] flex-col bg-surface-page relative overflow-hidden px-12 py-10">
        {/* Logo */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-brand">
            <IconBolt size={18} className="text-white" />
          </div>
          <span className="text-xl font-semibold text-brand tracking-tight">Forge</span>
        </div>

        {/* Center illustration */}
        <div className="flex-1 flex flex-col items-center justify-center gap-8">
          <AgentNetworkIllustration />
          <div className="text-center">
            <h1 className="text-2xl font-semibold text-fg-primary">Build AI agents. Ship faster.</h1>
            <p className="mt-2 text-base text-fg-secondary max-w-sm mx-auto">
              Self-hosted, multi-tenant RAG agent platform with embeddable chat — production-ready in minutes.
            </p>
          </div>
        </div>

        {/* Social proof */}
        <div className="flex items-center gap-6 opacity-30 shrink-0">
          {['Open Source', 'Self-Hosted', 'Enterprise Ready'].map((label) => (
            <span key={label} className="text-xs font-medium text-fg-secondary uppercase tracking-widest">
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Right panel */}
      <div className="flex flex-1 flex-col items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

function AgentNetworkIllustration() {
  return (
    <svg viewBox="0 0 360 280" className="w-full max-w-sm" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Central node — brand accent */}
      <g className="text-brand">
        <circle cx="180" cy="140" r="28" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="180" cy="140" r="14" fill="currentColor" fillOpacity="0.25" />
        <circle cx="180" cy="140" r="6" fill="currentColor" />
      </g>

      {/* Orbit nodes — ink */}
      <g className="text-fg-primary">
        {[
          { cx: 80, cy: 80 },
          { cx: 280, cy: 80 },
          { cx: 60, cy: 200 },
          { cx: 300, cy: 200 },
          { cx: 180, cy: 40 },
          { cx: 180, cy: 240 },
        ].map(({ cx, cy }, i) => (
          <g key={i}>
            <line x1={180} y1={140} x2={cx} y2={cy} stroke="currentColor" strokeWidth="0.75" strokeOpacity="0.15" strokeDasharray="4 4" />
            <circle cx={cx} cy={cy} r="10" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" />
            <circle cx={cx} cy={cy} r="4" fill="currentColor" fillOpacity="0.3" />
          </g>
        ))}

        {/* Secondary connections */}
        <line x1={80} y1={80} x2={60} y2={200} stroke="currentColor" strokeWidth="0.5" strokeOpacity="0.08" />
        <line x1={280} y1={80} x2={300} y2={200} stroke="currentColor" strokeWidth="0.5" strokeOpacity="0.08" />
      </g>
    </svg>
  )
}
