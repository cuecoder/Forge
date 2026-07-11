/** Counter snapshot of an ingestion run. */
export interface RunProgress {
  total: number;
  done: number;
  failed: number;
}

/**
 * Decides whether an ingestion run has finished based on its counters.
 * Returns 'completed' when every document succeeded, 'partial' when the run
 * finished with at least one failure, and null while documents are still
 * outstanding.
 */
export function computeRunCompletion(
  progress: RunProgress,
): 'completed' | 'partial' | null {
  const { total, done, failed } = progress;
  if (done + failed < total) {
    return null;
  }
  return failed > 0 ? 'partial' : 'completed';
}
