import type { Tenant, UpdateTenantRequest } from '@forge/contracts'
import { request } from '@/api/http'

/**
 * Tenant endpoints used only by workspace settings. The shared api layer has
 * no tenants module, so these live with the feature that consumes them.
 */
export function getTenant(id: string): Promise<Tenant> {
  return request<Tenant>(`/tenants/${id}`)
}

export function updateTenant(id: string, body: UpdateTenantRequest): Promise<Tenant> {
  return request<Tenant>(`/tenants/${id}`, { method: 'PATCH', body })
}

export function deleteTenant(id: string): Promise<void> {
  return request<void>(`/tenants/${id}`, { method: 'DELETE' })
}
