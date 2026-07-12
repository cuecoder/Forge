import type { DashboardStats } from '@forge/contracts'
import { request } from '../http'

export function stats(): Promise<DashboardStats> {
  return request<DashboardStats>('/dashboard/stats')
}
