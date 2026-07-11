import type {
  CreateKnowledgeBaseRequest,
  IngestionStatusResponse,
  KnowledgeBase,
  UpdateKnowledgeBaseRequest,
} from '@forge/contracts'
import { buildQuery, request, type ListParams, type Paginated } from '../http'

export function list(params?: ListParams): Promise<Paginated<KnowledgeBase>> {
  return request<Paginated<KnowledgeBase>>(`/knowledge-bases${buildQuery(params)}`)
}

export function get(id: string): Promise<KnowledgeBase> {
  return request<KnowledgeBase>(`/knowledge-bases/${id}`)
}

export function create(body: CreateKnowledgeBaseRequest): Promise<KnowledgeBase> {
  return request<KnowledgeBase>('/knowledge-bases', { method: 'POST', body })
}

export function update(
  id: string,
  body: UpdateKnowledgeBaseRequest,
): Promise<KnowledgeBase> {
  return request<KnowledgeBase>(`/knowledge-bases/${id}`, { method: 'PATCH', body })
}

export function remove(id: string): Promise<void> {
  return request<void>(`/knowledge-bases/${id}`, { method: 'DELETE' })
}

export function ingestionStatus(kbId: string): Promise<IngestionStatusResponse> {
  return request<IngestionStatusResponse>(`/knowledge-bases/${kbId}/ingestion-status`)
}
