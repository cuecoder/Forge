import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import type {
  IngestionSource,
  RawDocument,
} from './ingestion-source.interface';

export interface UploadedFile {
  /** Absolute path of the stored file on disk. */
  storagePath: string;
  /** Original filename as provided by the uploader. */
  originalName: string;
  mimeType: string;
}

/** Ingestion source backed by files already persisted to local storage. */
export class UploadSource implements IngestionSource {
  constructor(private readonly files: UploadedFile[]) {}

  async fetch(): Promise<RawDocument[]> {
    return Promise.all(
      this.files.map(async (file): Promise<RawDocument> => {
        const content = await readFile(file.storagePath);
        return {
          title: file.originalName,
          sourceUri: `upload://${encodeURIComponent(file.originalName)}`,
          mimeType: file.mimeType,
          content,
          contentHash: createHash('sha256').update(content).digest('hex'),
          sizeBytes: content.length,
        };
      }),
    );
  }
}
