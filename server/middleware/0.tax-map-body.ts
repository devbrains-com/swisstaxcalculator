import type { IncomingMessage } from 'node:http';
import { createError, defineEventHandler, getRequestHeader, setResponseHeader } from 'h3';
import { bodyLimitOf } from '~~/lib/taxes/bodyLimit';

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
 * Size cap of the bodies of the map endpoints and of POST /api/taxes (the routes and their
 * limits: lib/taxes/bodyLimit.ts). The body is read here with a limit (not trusting
 * Content-Length: chunked bodies have none) before anything else reads it; the handlers get it
 * from h3 (readBody) afterwards.
 */
export default defineEventHandler(async (event) => {
  const limit = bodyLimitOf(event.method, event.path);
  if (limit === undefined) return;
  const req = event.node.req as IncomingMessage & { rawBody?: Buffer };
  const tooLarge = () => {
    setResponseHeader(event, 'Connection', 'close');
    return createError({ statusCode: 413, statusMessage: 'Request body too large' });
  };
  if (Number(getRequestHeader(event, 'content-length')) > limit) throw tooLarge();
  if (req.readableEnded || req.rawBody !== undefined) return;
  const body = await readLimited(req, limit);
  if (body === undefined) throw tooLarge();
  req.rawBody = body;
});
