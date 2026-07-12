import type {
  CreateDataSourceRequest,
  DataSource,
  IngestionRun,
  UpdateDataSourceRequest,
  UploadResponse,
} from '@forge/contracts'
import { request, uploadFiles } from '../http'

export function listByKb(kbId: string): Promise<DataSource[]> {
  return request<DataSource[]>(`/knowledge-bases/${kbId}/data-sources`)
}

export function create(
  kbId: string,
  body: CreateDataSourceRequest,
): Promise<DataSource> {
  return request<DataSource>(`/knowledge-bases/${kbId}/data-sources`, {
    method: 'POST',
    body,
  })
}

export function update(
  id: string,
  body: UpdateDataSourceRequest,
): Promise<DataSource> {
  return request<DataSource>(`/data-sources/${id}`, { method: 'PATCH', body })
}

export function remove(id: string): Promise<void> {
  return request<void>(`/data-sources/${id}`, { method: 'DELETE' })
}

export function upload(id: string, files: File[]): Promise<UploadResponse> {
  return uploadFiles<UploadResponse>(`/data-sources/${id}/upload`, files)
}

export function sync(id: string): Promise<IngestionRun> {
  return request<IngestionRun>(`/data-sources/${id}/sync`, { method: 'POST' })
}
