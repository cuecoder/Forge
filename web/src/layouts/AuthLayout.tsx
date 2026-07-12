import { Outlet, Link } from 'react-router-dom'
import { IconBolt } from '@tabler/icons-react'

export function AuthLayout() {
  return (
    <div className="flex min-h-screen bg-surface-page font-display">
      {/* Left panel — dark contrast band, the one legitimate "dark" moment in the system */}
      <div className="dark-band relative hidden flex-col overflow-hidden px-12 py-10 lg:flex lg:w-[55%]">
        <div className="pointer-events-none absolute inset-0 grid-texture opacity-20" />

        {/* Logo */}
        <Link to="/" className="relative z-10 flex shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand">
            <IconBolt size={18} className="text-white" stroke={2.4} />
          </div>
          <span className="text-xl font-semibold tracking-tight text-white">Forge</span>
        </Link>

        {/* Center illustration */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-8">
          <AgentNetworkIllustration />
          <div className="text-center">
            <h1 className="text-2xl font-semibold text-white">
              Build agents. <span className="text-dark-accent">Ship faster.</span>
            </h1>
            <p className="mx-auto mt-2 max-w-sm text-base text-dark-text-2">
              Self-hosted, multi-tenant RAG agent platform with embeddable chat — production-ready in minutes.
            </p>
          </div>
        </div>

        {/* Social proof */}
        <div className="relative z-10 flex shrink-0 items-center gap-6">
          {['Open Source', 'Self-Hosted', 'Enterprise Ready'].map((label) => (
            <span key={label} className="text-xs font-medium uppercase tracking-widest text-dark-text-2">
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Right panel */}
      <div className="flex flex-1 flex-col items-center justify-center bg-surface px-6 py-12">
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
      <g className="text-dark-accent">
        <circle cx="180" cy="140" r="28" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="180" cy="140" r="14" fill="currentColor" fillOpacity="0.25" />
        <circle cx="180" cy="140" r="6" fill="currentColor" />
      </g>

      {/* Orbit nodes */}
      <g className="text-white">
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
