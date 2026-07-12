import type {
  ConnectorCatalogResponse,
  InstantiateConnectorRequest,
  Tool,
} from '@forge/contracts'
import { request } from '../http'

export function catalog(): Promise<ConnectorCatalogResponse> {
  return request<ConnectorCatalogResponse>('/connectors')
}

export function instantiate(
  slug: string,
  body: Omit<InstantiateConnectorRequest, 'slug'>,
): Promise<Tool> {
  return request<Tool>(`/connectors/${slug}/instantiate`, {
    method: 'POST',
    body: { slug, ...body } satisfies InstantiateConnectorRequest,
  })
}
