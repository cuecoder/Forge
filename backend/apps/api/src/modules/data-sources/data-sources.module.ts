import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DataSourcesController } from './data-sources.controller';
import { DataSourcesService } from './data-sources.service';
import { UploadFilesInterceptor } from './upload-files.interceptor';

@Module({
  imports: [JwtModule.register({})],
  controllers: [DataSourcesController],
  providers: [DataSourcesService, UploadFilesInterceptor],
})
export class DataSourcesModule {}
