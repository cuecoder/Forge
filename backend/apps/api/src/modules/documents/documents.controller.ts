import {
  Controller,
  Delete,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  ZodValidationPipe,
} from '@app/common';
import {
  zUuid,
  type Document,
  type DocumentListResponse,
  type IngestionStatusResponse,
  type OkResponse,
} from '@forge/contracts';
import { DocumentsService } from './documents.service';
import {
  ListDocumentsQuerySchema,
  type ListDocumentsQuery,
} from './list-documents.query';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get('knowledge-bases/:kbId/documents')
  list(
    @Param('kbId', new ZodValidationPipe(zUuid)) kbId: string,
    @Query(new ZodValidationPipe(ListDocumentsQuerySchema))
    query: ListDocumentsQuery,
  ): Promise<DocumentListResponse> {
    return this.documents.listForKnowledgeBase(kbId, query);
  }

  @Get('knowledge-bases/:kbId/ingestion-status')
  ingestionStatus(
    @Param('kbId', new ZodValidationPipe(zUuid)) kbId: string,
  ): Promise<IngestionStatusResponse> {
    return this.documents.ingestionStatus(kbId);
  }

  @Get('documents/:id')
  get(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<Document> {
    return this.documents.get(id);
  }

  @Delete('documents/:id')
  @Roles('owner', 'admin')
  remove(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.documents.remove(id);
  }
}
