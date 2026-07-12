import type {
  Agent,
  AgentListResponse,
  CreateAgentRequest,
  PublishAgentResponse,
  UpdateAgentRequest,
  UpdateWidgetConfigRequest,
} from '@forge/contracts'
import { buildQuery, request, type ListParams } from '../http'

export interface AgentListParams extends ListParams {
  status?: string
}

export function list(params?: AgentListParams): Promise<AgentListResponse> {
  return request<AgentListResponse>(`/agents${buildQuery(params)}`)
}

export function get(id: string): Promise<Agent> {
  return request<Agent>(`/agents/${id}`)
}

export function create(body: CreateAgentRequest): Promise<Agent> {
  return request<Agent>('/agents', { method: 'POST', body })
}

export function update(id: string, body: UpdateAgentRequest): Promise<Agent> {
  return request<Agent>(`/agents/${id}`, { method: 'PATCH', body })
}

export function remove(id: string): Promise<void> {
  return request<void>(`/agents/${id}`, { method: 'DELETE' })
}

export function publish(id: string): Promise<PublishAgentResponse> {
  return request<PublishAgentResponse>(`/agents/${id}/publish`, { method: 'POST' })
}

export function unpublish(id: string): Promise<Agent> {
  return request<Agent>(`/agents/${id}/publish`, { method: 'DELETE' })
}

export function rotateToken(id: string): Promise<PublishAgentResponse> {
  return request<PublishAgentResponse>(`/agents/${id}/rotate-token`, {
    method: 'POST',
  })
}

export function updateWidgetConfig(
  id: string,
  body: UpdateWidgetConfigRequest,
): Promise<Agent> {
  return request<Agent>(`/agents/${id}/widget`, { method: 'PATCH', body })
}
