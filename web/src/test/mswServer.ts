import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import {
  agentsPage,
  conversationsPage,
  documentsPage,
  kbFixture,
  meResponse,
  paginate,
  refreshResponse,
  setupStatusDone,
} from './fixtures'

const API = '/api/v1'

/**
 * Baseline happy-path handlers for the endpoints most components touch.
 * Individual tests override behavior with `server.use(...)`.
 */
export const defaultHandlers = [
  http.get(`${API}/setup/status`, () => HttpResponse.json(setupStatusDone)),
  http.post(`${API}/auth/refresh`, () => HttpResponse.json(refreshResponse)),
  http.get(`${API}/auth/me`, () => HttpResponse.json(meResponse)),

  http.get(`${API}/agents`, ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams.get('q')?.toLowerCase() ?? ''
    const status = url.searchParams.get('status')
    const items = agentsPage.items.filter(
      (agent) =>
        (!q || agent.name.toLowerCase().includes(q)) &&
        (!status || agent.status === status),
    )
    return HttpResponse.json(paginate(items))
  }),

  http.get(`${API}/knowledge-bases`, () => HttpResponse.json(paginate([kbFixture]))),
  http.get(`${API}/knowledge-bases/:id/documents`, () =>
    HttpResponse.json(documentsPage),
  ),
  http.get(`${API}/conversations`, () => HttpResponse.json(conversationsPage)),
]

export const server = setupServer(...defaultHandlers)
