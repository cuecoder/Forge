import type {
  LlmSettings,
  LlmTestRequest,
  LlmTestResponse,
  UpdateLlmSettingsRequest,
} from '@forge/contracts'
import { request } from '../http'

export function getLlm(): Promise<LlmSettings> {
  return request<LlmSettings>('/settings/llm')
}

export function updateLlm(body: UpdateLlmSettingsRequest): Promise<LlmSettings> {
  return request<LlmSettings>('/settings/llm', { method: 'PATCH', body })
}

export function testLlm(body: LlmTestRequest): Promise<LlmTestResponse> {
  return request<LlmTestResponse>('/settings/llm/test', { method: 'POST', body })
}
