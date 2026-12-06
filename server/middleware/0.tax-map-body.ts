import type { IncomingMessage } from 'node:http';
import {
  createError,
  defineEventHandler,
  getRequestHeader,
  getRequestIP,
  setResponseHeader
} from 'h3';
import {
  bodyLimitOf,
  createUploadBudget,
  largeUploadsAtOnce,
  largeUploadsPerClient,
  uploadDeadlineMs
} from '~~/lib/taxes/bodyLimit';

/**
 * Reads the body up to the limit and within the deadline. 'large' / 'late' otherwise: reading
 * stops there, the rest is never buffered (the request is left paused, not destroyed: the
 * response still has to go out).
 */
const readLimited = (req: IncomingMessage, limit: number, deadlineMs: number) =>
  new Promise<Buffer | 'large' | 'late'>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const finish = (result: Buffer | 'large' | 'late') => {
      clearTimeout(timer);
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      resolve(result);
    };
    const onData = (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        req.pause();
        finish('large');
      } else chunks.push(chunk);
    };
    const onEnd = () => finish(Buffer.concat(chunks));
    const onError = (err: Error) => {
      clearTimeout(timer);
      req.off('data', onData);
      req.off('end', onEnd);
      reject(err);
    };
    const timer = setTimeout(() => {
      req.pause();
      finish('late');
    }, deadlineMs);
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });

/** The large bodies of this process that are being read or worked on (/api/taxes batches) */
const largeUploads = createUploadBudget(largeUploadsAtOnce, largeUploadsPerClient);

/**
 * Size cap of the bodies of the map endpoints and of POST /api/taxes (the routes and their
 * limits: lib/taxes/bodyLimit.ts). The body is read here with a limit (not trusting
 * Content-Length: chunked bodies have none) and a deadline before anything else reads it; the
 * handlers get it from h3 (readBody) afterwards.
 *
 * A large body holds memory from its first byte: it is buffered here, then parsed and scanned by
 * the security module and the handler, all before the admission of the calculation
 * (server/utils/mapAdmission.ts) is asked. So only a few are taken at once, and one per client:
 * a place is held from here until the response is over and the work on the body has settled (a
 * lost connection alone does not free it: the handler holds it while its job waits or runs,
 * server/api/taxes.post.ts). A body that finds none is refused unread, with Retry-After: 429 if
 * the client has a large body in flight already, 503 if the places are taken by others.
 *
 * The client is the address the rate limiter of the security module counts by (the first entry
 * of X-Forwarded-For, the address of the connection without one). Traefik sets the header; who
 * could forge it would only get past the share per client, not past the budget.
 */
export default defineEventHandler(async (event) => {
  const limit = bodyLimitOf(event.method, event.path);
  if (limit === undefined) return;
  const req = event.node.req as IncomingMessage & { rawBody?: Buffer };
  /**
   * The body is not read (to its end): the connection is not used again. This runs before the
   * CORS handler of the security module, so a refusal names the headers of the route rule
   * itself (nuxt.config.ts, '/api/**'): a script of another origin can read the status and
   * Retry-After.
   */
  const refused = (statusCode: number, statusMessage: string) => {
    setResponseHeader(event, 'Connection', 'close');
    setResponseHeader(event, 'Access-Control-Allow-Origin', '*');
    setResponseHeader(event, 'Access-Control-Expose-Headers', 'Retry-After');
    return createError({ statusCode, statusMessage });
  };
  const tooLarge = () => refused(413, 'Request body too large');
  const length = Number(getRequestHeader(event, 'content-length'));
  if (length > limit.bytes) throw tooLarge();
  if (req.readableEnded || req.rawBody !== undefined) return;
  // unknown size (no or no valid Content-Length) counts as large
  if (limit.budgetAbove !== undefined && !(length <= limit.budgetAbove)) {
    const place = largeUploads.enter(getRequestIP(event, { xForwardedFor: true }) ?? '');
    if (place === 'client' || place === 'full') {
      setResponseHeader(event, 'Retry-After', 1);
      throw place === 'client'
        ? refused(429, 'One large request at a time')
        : refused(503, 'Busy, try again shortly');
    }
    const res = event.node.res;
    res.once('close', () => place.close(res.writableFinished));
    event.context.uploadPlace = place;
  }
  // the connection broke while the body arrived: nobody reads an answer, and it is no error of
  // the server (not logged as one)
  const body = await readLimited(req, limit.bytes, uploadDeadlineMs).catch(() => 'broken' as const);
  if (body === 'broken') throw refused(400, 'Request body incomplete');
  if (body === 'large') throw tooLarge();
  if (body === 'late') throw refused(408, 'Request body not received in time');
  req.rawBody = body;
});
