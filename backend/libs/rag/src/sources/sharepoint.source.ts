import type {
  IngestionSource,
  RawDocument,
} from './ingestion-source.interface';

/** Placeholder SharePoint ingestion source; connector support ships later. */
export class SharepointSource implements IngestionSource {
  fetch(): Promise<RawDocument[]> {
    const error = new Error(
      'SharePoint ingestion is not yet available',
    ) as Error & { code: string };
    error.code = 'NOT_IMPLEMENTED';
    return Promise.reject(error);
  }
}
