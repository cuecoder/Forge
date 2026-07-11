/** A document fetched from an ingestion source, prior to extraction. */
export interface RawDocument {
  title: string;
  sourceUri: string;
  mimeType: string;
  content: Buffer;
  /** Lowercase sha256 hex digest of `content`. */
  contentHash: string;
  sizeBytes: number;
}

/** A source of raw documents for knowledge-base ingestion. */
export interface IngestionSource {
  fetch(): Promise<RawDocument[]>;
}
