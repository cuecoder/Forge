import type { Document, DocumentListResponse } from '@forge/contracts'
import { buildQuery, request, type ListParams } from '../http'

export interface DocumentListParams extends ListParams {
  status?: string
}

export function listByKb(
  kbId: string,
  params?: DocumentListParams,
): Promise<DocumentListResponse> {
  return request<DocumentListResponse>(
    `/knowledge-bases/${kbId}/documents${buildQuery(params)}`,
  )
}

export function get(id: string): Promise<Document> {
  return request<Document>(`/documents/${id}`)
}

export function remove(id: string): Promise<void> {
  return request<void>(`/documents/${id}`, { method: 'DELETE' })
}
