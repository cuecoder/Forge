import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { paginate } from '@/test/fixtures'
import { server } from '@/test/mswServer'
import { renderWithProviders } from '@/test/renderWithProviders'
import { AgentsPage } from './AgentsPage'

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location-search">{location.search}</div>
}

function renderPage() {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/agents" element={<AgentsPage />} />
      </Routes>
      <LocationProbe />
    </>,
    { initialEntries: ['/agents'] },
  )
}

describe('AgentsPage', () => {
  it('renders one row per agent from the list response', async () => {
    renderPage()

    expect(await screen.findByText('Support Copilot')).toBeInTheDocument()
    expect(screen.getByText('Nova Draft')).toBeInTheDocument()
    // Provider/model column falls back for agents on tenant defaults.
    expect(screen.getByText('Anthropic · claude-sonnet-4-5')).toBeInTheDocument()
    expect(screen.getByText('Platform default')).toBeInTheDocument()
    expect(
      screen.getByText('Answers customer questions from the help center.'),
    ).toBeInTheDocument()
  })

  it('shows the onboarding empty state when there are no agents', async () => {
    server.use(
      http.get('/api/v1/agents', () => HttpResponse.json(paginate([]))),
    )

    renderPage()

    expect(await screen.findByText('No agents yet')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Create your first agent and connect it to your knowledge and tools.',
      ),
    ).toBeInTheDocument()
  })

  it('search input updates the q URL param and narrows the list', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Support Copilot')

    await user.type(screen.getByLabelText('Search agents'), 'nova')

    // Debounced search lands in the URL...
    await waitFor(
      () => expect(screen.getByTestId('location-search')).toHaveTextContent('q=nova'),
      { timeout: 3000 },
    )
    // ...and the refetched list only contains the match.
    await waitFor(
      () => expect(screen.queryByText('Support Copilot')).not.toBeInTheDocument(),
      { timeout: 3000 },
    )
    expect(screen.getByText('Nova Draft')).toBeInTheDocument()
  })

  it('shows the filtered empty state when the search matches nothing', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('Support Copilot')
    await user.type(screen.getByLabelText('Search agents'), 'zzz-no-match')

    expect(await screen.findByText('No matching agents', undefined, { timeout: 3000 }))
      .toBeInTheDocument()
    expect(screen.getByTestId('location-search')).toHaveTextContent('q=zzz-no-match')
  })
})
