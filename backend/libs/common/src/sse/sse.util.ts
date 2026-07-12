import type { Response } from 'express';

/** Prepares an express response for server-sent events streaming. */
export function initSse(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
}

/** Writes one SSE data event containing the JSON-serialized object. */
export function sseData(res: Response, obj: unknown): void {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

/** Writes the terminal `[DONE]` event and ends the response. */
export function sseDone(res: Response): void {
  res.write('data: [DONE]\n\n');
  res.end();
}

/**
 * Emits SSE comment heartbeats to keep intermediaries from closing the
 * connection. Returns a function that stops the heartbeat.
 */
export function startSseHeartbeat(
  res: Response,
  intervalMs = 15000,
): () => void {
  const timer = setInterval(() => {
    res.write(': ping\n\n');
  }, intervalMs);
  return () => clearInterval(timer);
}
