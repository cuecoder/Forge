import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  ZodValidationPipe,
} from '@app/common';
import {
  CreateDataSourceRequestSchema,
  UpdateDataSourceRequestSchema,
  zUuid,
  type CreateDataSourceRequest,
  type DataSource,
  type IngestionRun,
  type OkResponse,
  type UpdateDataSourceRequest,
  type UploadResponse,
} from '@forge/contracts';
import {
  DataSourcesService,
  type UploadRejection,
} from './data-sources.service';
import { UploadFilesInterceptor } from './upload-files.interceptor';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class DataSourcesController {
  constructor(private readonly dataSources: DataSourcesService) {}

  @Get('knowledge-bases/:kbId/data-sources')
  list(
    @Param('kbId', new ZodValidationPipe(zUuid)) kbId: string,
  ): Promise<DataSource[]> {
    return this.dataSources.listForKnowledgeBase(kbId);
  }

  @Post('knowledge-bases/:kbId/data-sources')
  @Roles('owner', 'admin')
  create(
    @Param('kbId', new ZodValidationPipe(zUuid)) kbId: string,
    @Body(new ZodValidationPipe(CreateDataSourceRequestSchema))
    dto: CreateDataSourceRequest,
  ): Promise<DataSource> {
    return this.dataSources.create(kbId, dto);
  }

  @Patch('data-sources/:id')
  @Roles('owner', 'admin')
  update(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @Body(new ZodValidationPipe(UpdateDataSourceRequestSchema))
    dto: UpdateDataSourceRequest,
  ): Promise<DataSource> {
    return this.dataSources.update(id, dto);
  }

  @Delete('data-sources/:id')
  @Roles('owner', 'admin')
  remove(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<OkResponse> {
    return this.dataSources.remove(id);
  }

  @Post('data-sources/:id/upload')
  @Roles('owner', 'admin')
  @UseInterceptors(UploadFilesInterceptor)
  upload(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ): Promise<UploadResponse & { failed: UploadRejection[] }> {
    return this.dataSources.uploadFiles(id, files ?? []);
  }

  @Post('data-sources/:id/sync')
  @Roles('owner', 'admin')
  sync(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
  ): Promise<IngestionRun> {
    return this.dataSources.sync(id);
  }
}
