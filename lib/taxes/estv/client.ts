/* eslint-disable no-console */
import https from 'https';

export const ESTV_API_BASE =
  'https://swisstaxcalculator.estv.admin.ch/delegate/ost-integration/v1/lg-proxy/operation/c3b67379_ESTV';

// ESTV codes as used by the official calculator
export const estvRelationship = { s: 1, m: 2, c: 3, rp: 4 } as const;
export const estvConfession = { protestant: 1, roman: 2, christ: 3, other: 5 } as const;

export interface EstvSimpleTaxesRequest {
  TaxYear: number;
  TaxLocationID: number;
  Relationship: number;
  Confession1: number;
  Confession2: number;
  Children: { Age: number }[];
  TaxableIncomeCanton: number;
  TaxableIncomeFed: number;
  TaxableFortune: number;
}

export interface EstvSimpleTaxesResponse {
  IncomeTaxFed: number;
  IncomeTaxCanton: number;
  IncomeTaxCity: number;
  IncomeTaxChurch: number;
  FortuneTaxCanton: number;
  FortuneTaxCity: number;
  FortuneTaxChurch: number;
  PersonalTax: number;
  TotalTax: number;
  TaxCredit: number;
  TotalNetTax: number;
  IncomeSimpleTaxFed: number;
  IncomeSimpleTaxCanton: number;
  IncomeSimpleTaxCity: number;
  FortuneSimpleTaxCanton: number;
  FortuneSimpleTaxCity: number;
}

const postOnce = (urlPath: string, body: object): Promise<string> => {
  const postData = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = https.request(
      `${ESTV_API_BASE}${urlPath}`,
      {
        method: 'POST',
        timeout: 60_000,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const data = Buffer.concat(chunks).toString();
          if (res.statusCode !== 200) {
            reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 200)}`));
            return;
          }
          resolve(data);
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Request timeout')));
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
};

export const estvPost = async (urlPath: string, body: object, retries = 8): Promise<string> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await postOnce(urlPath, body);
    } catch (err) {
      if (attempt >= retries) throw err;
      await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * 2 ** attempt, 30_000)));
    }
  }
};

export const estvCalculateSimpleTaxes = async (
  request: EstvSimpleTaxesRequest
): Promise<EstvSimpleTaxesResponse> => {
  const data = await estvPost('/API_calculateSimpleTaxes', { SimKey: null, ...request });
  const parsed = JSON.parse(data) as { response: EstvSimpleTaxesResponse & { Location?: unknown } };
  if (!parsed.response) throw new Error(`Invalid ESTV response: ${data.slice(0, 200)}`);
  const { Location: _location, ...response } = parsed.response;
  return response;
};

/** Runs the async mapper over all items with a limited concurrency, keeping the order */
export const mapConcurrent = async <T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
  onProgress?: (done: number, total: number) => void
): Promise<R[]> => {
  const results: R[] = new Array(items.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await mapper(items[index], index);
      done++;
      if (onProgress && (done % 250 === 0 || done === items.length)) onProgress(done, items.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
};
