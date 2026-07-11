import type {
  CreateToolRequest,
  SetToolSecretsRequest,
  TestToolRequest,
  TestToolResponse,
  Tool,
  UpdateToolRequest,
} from '@forge/contracts'
import { buildQuery, request, type ListParams, type Paginated } from '../http'

export function list(params?: ListParams): Promise<Paginated<Tool>> {
  return request<Paginated<Tool>>(`/tools${buildQuery(params)}`)
}

export function get(id: string): Promise<Tool> {
  return request<Tool>(`/tools/${id}`)
}

export function create(body: CreateToolRequest): Promise<Tool> {
  return request<Tool>('/tools', { method: 'POST', body })
}

export function update(id: string, body: UpdateToolRequest): Promise<Tool> {
  return request<Tool>(`/tools/${id}`, { method: 'PATCH', body })
}

export function remove(id: string): Promise<void> {
  return request<void>(`/tools/${id}`, { method: 'DELETE' })
}

export function setSecrets(id: string, body: SetToolSecretsRequest): Promise<Tool> {
  return request<Tool>(`/tools/${id}/secrets`, { method: 'PUT', body })
}

export function test(id: string, body: TestToolRequest): Promise<TestToolResponse> {
  return request<TestToolResponse>(`/tools/${id}/test`, { method: 'POST', body })
}
