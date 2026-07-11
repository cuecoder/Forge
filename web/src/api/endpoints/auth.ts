import type {
  AcceptInviteRequest,
  LoginRequest,
  LoginResponse,
  LogoutResponse,
  MeResponse,
} from '@forge/contracts'
import { request } from '../http'

export { refreshAccessToken as refresh } from '../refresh'

export function login(body: LoginRequest): Promise<LoginResponse> {
  return request<LoginResponse>('/auth/login', { method: 'POST', body })
}

export function logout(): Promise<LogoutResponse> {
  return request<LogoutResponse>('/auth/logout', { method: 'POST' })
}

export function me(): Promise<MeResponse> {
  return request<MeResponse>('/auth/me')
}

export function acceptInvite(body: AcceptInviteRequest): Promise<LoginResponse> {
  return request<LoginResponse>('/auth/accept-invite', { method: 'POST', body })
}
