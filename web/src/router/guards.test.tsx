import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { memberUser } from '@/test/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { RequireAuth, RequireRole } from './guards'

describe('RequireAuth', () => {
  it('redirects anonymous users to /login', () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<div>Dashboard Content</div>} />
        </Route>
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>,
      {
        initialEntries: ['/dashboard'],
        auth: { status: 'anon', user: null, tenant: null },
      },
    )

    expect(screen.getByText('Login Page')).toBeInTheDocument()
    expect(screen.queryByText('Dashboard Content')).not.toBeInTheDocument()
  })

  it('redirects to /register while the instance still needs setup', () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<div>Dashboard Content</div>} />
        </Route>
        <Route path="/register" element={<div>Setup Wizard</div>} />
      </Routes>,
      {
        initialEntries: ['/dashboard'],
        auth: { status: 'anon', user: null, tenant: null, needsSetup: true },
      },
    )

    expect(screen.getByText('Setup Wizard')).toBeInTheDocument()
  })

  it('renders the outlet for an authenticated session', () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<div>Dashboard Content</div>} />
        </Route>
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>,
      { initialEntries: ['/dashboard'] },
    )

    expect(screen.getByText('Dashboard Content')).toBeInTheDocument()
  })
})

describe('RequireRole', () => {
  it('bounces members without the permission to the dashboard', () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireRole perm="agents.write" />}>
          <Route path="/agents/new" element={<div>Agent Builder</div>} />
        </Route>
        <Route path="/dashboard" element={<div>Dashboard Home</div>} />
      </Routes>,
      {
        initialEntries: ['/agents/new'],
        auth: { user: memberUser },
      },
    )

    expect(screen.getByText('Dashboard Home')).toBeInTheDocument()
    expect(screen.queryByText('Agent Builder')).not.toBeInTheDocument()
  })

  it('lets an owner through', () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireRole perm="agents.write" />}>
          <Route path="/agents/new" element={<div>Agent Builder</div>} />
        </Route>
        <Route path="/dashboard" element={<div>Dashboard Home</div>} />
      </Routes>,
      { initialEntries: ['/agents/new'] },
    )

    expect(screen.getByText('Agent Builder')).toBeInTheDocument()
  })
})
