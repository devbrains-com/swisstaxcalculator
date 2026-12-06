import type { H3Event } from 'h3';
import type { UploadPlace } from '~~/lib/taxes/bodyLimit';

declare module 'h3' {
  interface H3EventContext {
    /** The place of a large body in the budget (server/middleware/0.tax-map-body.ts) */
    uploadPlace?: UploadPlace;
    clientGone?: AbortSignal;
  }
}

/**
 * Aborts when the connection is lost before the response went out (the client left, or the
 * proxy cancelled for it). Passed to the admission: a request nobody waits for leaves the queue
 * and is not calculated. The response is watched, not the request: the request ends as soon as
 * its body is read.
 */
export const clientGone = (event: H3Event): AbortSignal => {
  const known = event.context.uploadPlace?.signal ?? event.context.clientGone;
  if (known) return known;
  const res = event.node.res;
  const gone = new AbortController();
  if (res.closed) {
    if (!res.writableFinished) gone.abort();
  } else {
    res.once('close', () => {
      if (!res.writableFinished) gone.abort();
    });
  }
  event.context.clientGone = gone.signal;
  return gone.signal;
};
