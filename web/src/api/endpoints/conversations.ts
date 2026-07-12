import type {
  Conversation,
  ConversationListQuery,
  ConversationListResponse,
  Message,
} from '@forge/contracts'
import { buildQuery, request } from '../http'

export type ConversationListParams = Partial<ConversationListQuery>

export function list(
  params?: ConversationListParams,
): Promise<ConversationListResponse> {
  return request<ConversationListResponse>(`/conversations${buildQuery(params)}`)
}

export function get(id: string): Promise<Conversation> {
  return request<Conversation>(`/conversations/${id}`)
}

export function messages(id: string): Promise<Message[]> {
  return request<Message[]>(`/conversations/${id}/messages`)
}

export function remove(id: string): Promise<void> {
  return request<void>(`/conversations/${id}`, { method: 'DELETE' })
}
