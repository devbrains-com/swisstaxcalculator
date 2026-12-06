import type { IncomingMessage } from 'node:http';
import { createError, defineEventHandler, getRequestHeader, setResponseHeader } from 'h3';

/**
 * The largest valid body (a couple with every advanced input and 20 children with age, education
 * and childcare costs) has about 1'500 bytes; a usual one stays below 300.
 */
export const taxMapMaxBodyBytes = 4096;

/**
 * Reads the body up to the limit. Undefined if it is larger: reading stops there, the rest is
 * never buffered (the request is left paused, not destroyed: the 413 still has to go out).
 */
const readLimited = (req: IncomingMessage, limit: number) =>
  new Promise<Buffer | undefined>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const finish = (result: Buffer | undefined) => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      resolve(result);
    };
    const onData = (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        req.pause();
        finish(undefined);
      } else chunks.push(chunk);
    };
    const onEnd = () => finish(Buffer.concat(chunks));
    const onError = (err: Error) => {
      req.off('data', onData);
      req.off('end', onEnd);
      reject(err);
    };
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });

/**
 * Size cap of the bodies of POST /api/tax-map, /api/tax-map/detail, /api/tax-map/ledger,
 * /api/capital-map, /api/marriage-map, /api/year-map and /api/year-map/detail (the largest valid
 * bodies of the other maps have about 250 and 150 bytes, the year comparison sends the body of
 * the income map and two years). The body is read here with
 * a limit (not trusting Content-Length: chunked bodies have none) before anything else reads it;
 * the handlers get it from h3 (readBody) afterwards.
 */
export default defineEventHandler(async (event) => {
  if (
    event.method !== 'POST' ||
    !/^\/api\/(tax-map(\/(detail|ledger))?|capital-map|marriage-map|year-map(\/detail)?)\/?(\?|$)/.test(
      event.path
    )
  )
    return;
  const req = event.node.req as IncomingMessage & { rawBody?: Buffer };
  const tooLarge = () => {
    setResponseHeader(event, 'Connection', 'close');
    return createError({ statusCode: 413, statusMessage: 'Request body too large' });
  };
  if (Number(getRequestHeader(event, 'content-length')) > taxMapMaxBodyBytes) throw tooLarge();
  if (req.readableEnded || req.rawBody !== undefined) return;
  const body = await readLimited(req, taxMapMaxBodyBytes);
  if (body === undefined) throw tooLarge();
  req.rawBody = body;
});
