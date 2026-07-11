import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Observable } from 'rxjs';
import { EnvService } from '@app/common';
import { createUploadMulterOptions } from './upload.multer';

export const UPLOAD_FILES_FIELD = 'files';
export const UPLOAD_MAX_FILES = 10;

/**
 * `FilesInterceptor('files', 10, ...)` configured from EnvService instead of
 * literals baked into a decorator: files land under `UPLOAD_DIR/<tenantId>`
 * and each file is limited to `UPLOAD_MAX_BYTES`.
 */
@Injectable()
export class UploadFilesInterceptor implements NestInterceptor {
  private readonly delegate: NestInterceptor;

  constructor(envService: EnvService) {
    const MixinInterceptor = FilesInterceptor(
      UPLOAD_FILES_FIELD,
      UPLOAD_MAX_FILES,
      createUploadMulterOptions(
        envService.env.UPLOAD_DIR,
        envService.env.UPLOAD_MAX_BYTES,
      ),
    );
    this.delegate = new MixinInterceptor();
  }

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> | Promise<Observable<unknown>> {
    return this.delegate.intercept(context, next);
  }
}
