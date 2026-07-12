import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  ZodValidationPipe,
  type Page,
} from '@app/common';
import {
  CreateAgentRequestSchema,
  UpdateAgentRequestSchema,
  UpdateWidgetConfigRequestSchema,
  zUuid,
  type Agent,
  type CreateAgentRequest,
  type OkResponse,
  type PublishAgentResponse,
  type UpdateAgentRequest,
  type UpdateWidgetConfigRequest,
  type WidgetConfig,
} from '@forge/contracts';
import {
  AgentListQuerySchema,
  AgentsService,
  type AgentListQuery,
} from './agents.service';

@Controller('agents')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(AgentListQuerySchema)) query: AgentListQuery,
  ): Promise<Page<Agent>> {
    return this.agents.list(query);
  }

  @Post()
  @Roles('owner', 'admin')
  create(
    @Body(new ZodValidationPipe(CreateAgentRequestSchema))
    dto: CreateAgentRequest,
  ): Promise<Agent> {
    return this.agents.create(dto);
  }

  @Get(':id')
  get(@Param('id', new ZodValidationPipe(zUuid)) id: string): Promise<Agent> {
    return this.agents.get(id);
  }

  @Patch(':id')
  @Roles('owner', 'admin')
  update(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(UpdateAgentRequestSchema))
    dto: UpdateAgentRequest,
  ): Promise<Agent> {
    return this.agents.update(id, dto);
  }

  @Delete(':id')
  @Roles('owner', 'admin')
  remove(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.agents.remove(id);
  }

  @Post(':id/publish')
  @Roles('owner', 'admin')
  @HttpCode(200)
  publish(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<PublishAgentResponse> {
    return this.agents.publish(id);
  }

  @Post(':id/rotate-token')
  @Roles('owner', 'admin')
  @HttpCode(200)
  rotateToken(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<PublishAgentResponse> {
    return this.agents.rotateToken(id);
  }

  @Delete(':id/publish')
  @Roles('owner', 'admin')
  unpublish(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.agents.unpublish(id);
  }

  @Patch(':id/widget')
  @Roles('owner', 'admin')
  updateWidget(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(UpdateWidgetConfigRequestSchema))
    dto: UpdateWidgetConfigRequest,
  ): Promise<WidgetConfig> {
    return this.agents.updateWidget(id, dto);
  }
}
