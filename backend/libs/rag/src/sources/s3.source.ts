import type {
  IngestionSource,
  RawDocument,
} from './ingestion-source.interface';

/** Placeholder S3 ingestion source; connector support ships later. */
export class S3Source implements IngestionSource {
  fetch(): Promise<RawDocument[]> {
    const error = new Error(
      'S3 ingestion is not yet available',
    ) as Error & { code: string };
    error.code = 'NOT_IMPLEMENTED';
    return Promise.reject(error);
  }
}
