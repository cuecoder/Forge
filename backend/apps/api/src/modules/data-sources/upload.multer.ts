import { mkdir } from 'node:fs';
import { join } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage } from 'multer';
import { newId } from '@app/common';
import { tenantContext } from '@app/db';
import {
  isAllowedUploadMime,
  normalizeMimeType,
  sanitizeExtension,
} from './upload-validation';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tenant id for the current upload: the ALS tenant context when bound, else
 * the JWT payload JwtAuthGuard attached to the request (guards run before
 * interceptors, so `req.user` is always populated by the time multer runs).
 */
function requestTenantId(req: object): string | undefined {
  const fromContext = tenantContext.get()?.tenantId;
  if (fromContext) {
    return fromContext;
  }
  return (req as { user?: { tid?: string } }).user?.tid;
}

/**
 * Multer options for document uploads: files are stored on disk under
 * `<uploadDir>/<tenantId>/<newId()><sanitized ext>`, capped at `maxBytes`
 * each, and non-allowlisted mime types are rejected up front.
 */
export function createUploadMulterOptions(
  uploadDir: string,
  maxBytes: number,
): MulterOptions {
  return {
    storage: diskStorage({
      destination: (req, _file, callback) => {
        const tenantId = requestTenantId(req);
        if (!tenantId || !UUID_RE.test(tenantId)) {
          callback(
            new BadRequestException({
              code: 'TENANT_CONTEXT_MISSING',
              message: 'Tenant context is not available for this upload',
            }),
            '',
          );
          return;
        }
        const dir = join(uploadDir, tenantId);
        mkdir(dir, { recursive: true }, (error) => callback(error, dir));
      },
      filename: (_req, file, callback) => {
        callback(null, `${newId()}${sanitizeExtension(file.originalname)}`);
      },
    }),
    limits: { fileSize: maxBytes },
    fileFilter: (_req, file, callback) => {
      if (!isAllowedUploadMime(file.mimetype)) {
        callback(
          new BadRequestException({
            code: 'UNSUPPORTED_FILE_TYPE',
            message: `Unsupported upload mime type '${normalizeMimeType(file.mimetype)}'`,
          }),
          false,
        );
        return;
      }
      callback(null, true);
    },
  };
}
