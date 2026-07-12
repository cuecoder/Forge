import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  ZodValidationPipe,
} from '@app/common';
import {
  InstantiateConnectorRequestSchema,
  zSlug,
  type ConnectorCatalogResponse,
  type InstantiateConnectorRequest,
  type Tool,
} from '@forge/contracts';
import { CONNECTOR_TEMPLATES } from '@app/tools';
import { ConnectorsService } from './connectors.service';

@Controller('connectors')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ConnectorsController {
  constructor(private readonly connectorsService: ConnectorsService) {}

  @Get()
  catalog(): ConnectorCatalogResponse {
    return { templates: [...CONNECTOR_TEMPLATES] };
  }

  @Post(':slug/instantiate')
  @Roles('admin', 'owner')
  instantiate(
    @Param('slug', new ZodValidationPipe(zSlug)) slug: string,
    @Body(new ZodValidationPipe(InstantiateConnectorRequestSchema))
    body: InstantiateConnectorRequest,
  ): Promise<Tool> {
    return this.connectorsService.instantiate(slug, body);
  }
}
