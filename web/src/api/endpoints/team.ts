import type {
  CreateInviteRequest,
  Invite,
  InviteResponse,
  TeamMember,
  UpdateUserRequest,
} from '@forge/contracts'
import { request } from '../http'

export function members(): Promise<TeamMember[]> {
  return request<TeamMember[]>('/users')
}

export function updateUser(id: string, body: UpdateUserRequest): Promise<TeamMember> {
  return request<TeamMember>(`/users/${id}`, { method: 'PATCH', body })
}

export function removeUser(id: string): Promise<void> {
  return request<void>(`/users/${id}`, { method: 'DELETE' })
}

export function invites(): Promise<Invite[]> {
  return request<Invite[]>('/users/invites')
}

export function createInvite(body: CreateInviteRequest): Promise<InviteResponse> {
  return request<InviteResponse>('/users/invites', { method: 'POST', body })
}

export function revokeInvite(id: string): Promise<void> {
  return request<void>(`/users/invites/${id}`, { method: 'DELETE' })
}
