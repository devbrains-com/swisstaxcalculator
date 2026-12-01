import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import { dataParsedBasePath } from '../constants';

/**
 * Loading of the parsed tax data.
 *
 * Data is loaded asynchronously once per key (memoized promise, safe for concurrent
 * calculations) and kept in memory. The calculation itself is synchronous and reads the loaded
 * data from LoadedByYearAndCanton caches; preloadTaxData() (data/preload.ts) loads everything a
 * calculation needs.
 */
const promises = new Map<string, Promise<unknown>>();

export const memoize = <T>(key: string, load: () => Promise<T>): Promise<T> => {
  let promise = promises.get(key) as Promise<T> | undefined;
  if (!promise) {
    promise = load();
    promises.set(key, promise);
    promise.catch(() => promises.delete(key));
  }
  return promise;
};

/** Two level cache (year, canton) for fast synchronous access to loaded data */
export class LoadedByYearAndCanton<T> {
  private readonly byYear = new Map<number, Map<number, T>>();

  set(year: number, cantonId: number, value: T) {
    let byCanton = this.byYear.get(year);
    if (!byCanton) {
      byCanton = new Map();
      this.byYear.set(year, byCanton);
    }
    byCanton.set(cantonId, value);
  }

  get(year: number, cantonId: number, name: string): T {
    const value = this.byYear.get(year)?.get(cantonId);
    if (value === undefined) {
      throw new Error(
        `Tax data "${name}/${year}/${cantonId}" is not loaded, call preloadTaxData() first`
      );
    }
    return value;
  }
}

/** Path of a parsed data file, relative to data/parsed/ */
export const dataPath = (relativePath: string) =>
  path.resolve(`${dataParsedBasePath}${relativePath}`);

export const dataFileExists = (relativePath: string) => existsSync(dataPath(relativePath));

export const readDataJson = async <T>(relativePath: string): Promise<T> =>
  JSON.parse((await readFile(dataPath(relativePath))).toString()) as T;
