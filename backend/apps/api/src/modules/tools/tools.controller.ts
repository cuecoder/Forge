import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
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
  CreateToolRequestSchema,
  PageQuerySchema,
  SetToolSecretsRequestSchema,
  TestToolRequestSchema,
  UpdateToolRequestSchema,
  zUuid,
  type CreateToolRequest,
  type OkResponse,
  type PageQuery,
  type SetToolSecretsRequest,
  type TestToolRequest,
  type TestToolResponse,
  type Tool,
  type UpdateToolRequest,
} from '@forge/contracts';
import { ToolsService } from './tools.service';

@Controller('tools')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ToolsController {
  constructor(private readonly toolsService: ToolsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(PageQuerySchema)) query: PageQuery,
  ): Promise<Page<Tool>> {
    return this.toolsService.list(query);
  }

  @Post()
  @Roles('admin', 'owner')
  create(
    @Body(new ZodValidationPipe(CreateToolRequestSchema))
    body: CreateToolRequest,
  ): Promise<Tool> {
    return this.toolsService.create(body);
  }

  @Get(':id')
  get(@Param('id', new ZodValidationPipe(zUuid)) id: string): Promise<Tool> {
    return this.toolsService.get(id);
  }

  @Patch(':id')
  @Roles('admin', 'owner')
  update(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(UpdateToolRequestSchema))
    body: UpdateToolRequest,
  ): Promise<Tool> {
    return this.toolsService.update(id, body);
  }

  @Delete(':id')
  @Roles('admin', 'owner')
  remove(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.toolsService.remove(id);
  }

  @Put(':id/secrets')
  @Roles('admin', 'owner')
  setSecrets(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(SetToolSecretsRequestSchema))
    body: SetToolSecretsRequest,
  ): Promise<OkResponse> {
    return this.toolsService.setSecrets(id, body);
  }

  @Post(':id/test')
  @Roles('admin', 'owner')
  @HttpCode(200)
  test(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(TestToolRequestSchema)) body: TestToolRequest,
  ): Promise<TestToolResponse> {
    return this.toolsService.test(id, body);
  }
}
