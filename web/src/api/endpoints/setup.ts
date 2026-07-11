import type {
  SetupRequest,
  SetupResponse,
  SetupStatusResponse,
} from '@forge/contracts'
import { request } from '../http'

export function status(): Promise<SetupStatusResponse> {
  return request<SetupStatusResponse>('/setup/status')
}

export function create(body: SetupRequest): Promise<SetupResponse> {
  return request<SetupResponse>('/setup', { method: 'POST', body })
}
