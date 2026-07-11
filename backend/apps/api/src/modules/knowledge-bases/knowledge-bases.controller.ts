import {
  Body,
  Controller,
  Delete,
  Get,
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
  CreateKnowledgeBaseRequestSchema,
  PageQuerySchema,
  UpdateKnowledgeBaseRequestSchema,
  zUuid,
  type CreateKnowledgeBaseRequest,
  type KnowledgeBase,
  type OkResponse,
  type PageQuery,
  type UpdateKnowledgeBaseRequest,
} from '@forge/contracts';
import { KnowledgeBasesService } from './knowledge-bases.service';

@Controller('knowledge-bases')
@UseGuards(JwtAuthGuard, RolesGuard)
export class KnowledgeBasesController {
  constructor(private readonly knowledgeBases: KnowledgeBasesService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(PageQuerySchema)) query: PageQuery,
  ): Promise<Page<KnowledgeBase>> {
    return this.knowledgeBases.list(query);
  }

  @Post()
  @Roles('owner', 'admin')
  create(
    @Body(new ZodValidationPipe(CreateKnowledgeBaseRequestSchema))
    dto: CreateKnowledgeBaseRequest,
  ): Promise<KnowledgeBase> {
    return this.knowledgeBases.create(dto);
  }

  @Get(':id')
  get(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<KnowledgeBase> {
    return this.knowledgeBases.get(id);
  }

  @Patch(':id')
  @Roles('owner', 'admin')
  update(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(UpdateKnowledgeBaseRequestSchema))
    dto: UpdateKnowledgeBaseRequest,
    // Raw body (pre-validation) so attempts to change stripped embedding
    // fields can be rejected explicitly instead of silently ignored.
    @Body() rawBody: Record<string, unknown>,
  ): Promise<KnowledgeBase> {
    return this.knowledgeBases.update(id, dto, rawBody);
  }

  @Delete(':id')
  @Roles('owner', 'admin')
  remove(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.knowledgeBases.remove(id);
  }
}
