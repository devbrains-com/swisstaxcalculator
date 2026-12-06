import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AdmissionAborted, AdmissionError, createAdmission } from '../admission';
import { createUploadBudget, type UploadPlace } from '../bodyLimit';

/** A job that ends when told to */
const job = () => {
  let finish!: (value: string) => void;
  let fail!: (err: Error) => void;
  const done = new Promise<string>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  return { work: () => done, finish, fail };
};
const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));

describe('admission of expensive work', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('runs at most `concurrent` jobs, the others wait in order', async () => {
    const admission = createAdmission({ concurrent: 2, queue: 2, waitMs: 1000 });
    const jobs = [job(), job(), job(), job()];
    const started: number[] = [];
    const results = jobs.map((entry, index) =>
      admission.run(() => {
        started.push(index);
        return entry.work();
      })
    );
    await tick();
    expect(started).toEqual([0, 1]);
    expect(admission.stats()).toEqual({ running: 2, waiting: 2, refused: 0, aborted: 0 });
    jobs[1].finish('b');
    await tick();
    await tick();
    // the slot goes to the one that waited longest
    expect(started).toEqual([0, 1, 2]);
    jobs[0].finish('a');
    jobs[2].finish('c');
    jobs[3].finish('d');
    expect(await Promise.all(results)).toEqual(['a', 'b', 'c', 'd']);
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 0, aborted: 0 });
  });

  test('beyond the queue a job is refused at once, with the time to retry', async () => {
    const admission = createAdmission({ concurrent: 1, queue: 1, waitMs: 1000, retryAfter: 3 });
    const first = job();
    const second = job();
    const running = admission.run(first.work);
    const queued = admission.run(second.work);
    const work = vi.fn();
    const refused = admission.run(work);
    await expect(refused).rejects.toBeInstanceOf(AdmissionError);
    await expect(refused).rejects.toMatchObject({ retryAfter: 3 });
    // it never started, and it cost nothing
    expect(work).not.toHaveBeenCalled();
    expect(admission.stats()).toEqual({ running: 1, waiting: 1, refused: 1, aborted: 0 });
    first.finish('a');
    second.finish('b');
    expect(await Promise.all([running, queued])).toEqual(['a', 'b']);
  });

  test('a job that waits too long is refused and leaves the queue', async () => {
    const admission = createAdmission({ concurrent: 1, queue: 2, waitMs: 500 });
    const first = job();
    const running = admission.run(first.work);
    const work = vi.fn(() => 'late');
    const waited = admission.run(work);
    const outcome = waited.catch((err) => err);
    await vi.advanceTimersByTimeAsync(499);
    expect(admission.stats().waiting).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toBeInstanceOf(AdmissionError);
    expect(admission.stats()).toEqual({ running: 1, waiting: 0, refused: 1, aborted: 0 });
    // its slot is not taken when the running job ends
    first.finish('a');
    await running;
    expect(work).not.toHaveBeenCalled();
    expect(admission.stats().running).toBe(0);
    expect(await admission.run(() => 'next')).toBe('next');
  });

  test('a slot is not handed to a job whose time is up, even if its timer is late', async () => {
    // a job that blocks the thread delays the timers: the clock is ahead of them
    let clock = 0;
    const admission = createAdmission({ concurrent: 1, queue: 3, waitMs: 500, now: () => clock });
    const first = job();
    const running = admission.run(first.work);
    const late = vi.fn(() => 'late');
    const expired = admission.run(late).catch((err) => err);
    clock = 400;
    const inTime = admission.run(() => 'in time');
    // 200 ms later by the clock, no timer has fired: the first waited 600 ms, the second 200
    clock = 600;
    first.finish('a');
    await running;
    expect(await expired).toBeInstanceOf(AdmissionError);
    expect(late).not.toHaveBeenCalled();
    expect(await inTime).toBe('in time');
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 1, aborted: 0 });
    // the late timer of the refused job changes nothing
    await vi.advanceTimersByTimeAsync(1000);
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 1, aborted: 0 });
  });

  test('a failed job frees its slot', async () => {
    const admission = createAdmission({ concurrent: 1, queue: 1, waitMs: 1000 });
    await expect(
      admission.run(() => {
        throw new Error('broken');
      })
    ).rejects.toThrow('broken');
    const first = job();
    const failing = admission.run(first.work);
    const next = admission.run(() => 'after');
    first.fail(new Error('later'));
    await expect(failing).rejects.toThrow('later');
    expect(await next).toBe('after');
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 0, aborted: 0 });
  });

  test('a burst: what does not fit is refused, nothing is left behind', async () => {
    const admission = createAdmission({ concurrent: 2, queue: 8, waitMs: 2000 });
    const jobs = Array.from({ length: 100 }, job);
    const outcomes = jobs.map((entry) =>
      admission.run(entry.work).then(
        () => 'done',
        (err) => (err instanceof AdmissionError ? 'refused' : 'failed')
      )
    );
    await tick();
    expect(admission.stats()).toEqual({ running: 2, waiting: 8, refused: 90, aborted: 0 });
    jobs.forEach((entry) => entry.finish('x'));
    const counts = (await Promise.all(outcomes)).reduce<Record<string, number>>(
      (all, outcome) => ({ ...all, [outcome]: (all[outcome] ?? 0) + 1 }),
      {}
    );
    expect(counts).toEqual({ done: 10, refused: 90 });
    expect(admission.stats()).toMatchObject({ running: 0, waiting: 0 });
  });
});

describe('admission of work that blocks the thread', () => {
  /** Callers that arrive in separate tasks of one turn of the event loop, like requests */
  const arrive = async (admission: ReturnType<typeof createAdmission>, count: number) => {
    const outcomes: Promise<string>[] = [];
    await new Promise<void>((resolve) => {
      for (let index = 0; index < count; index++) {
        setTimeout(() => {
          outcomes.push(
            admission
              .run(() => 'done')
              .catch((err) => (err instanceof AdmissionError ? 'refused' : 'failed'))
          );
          if (outcomes.length === count) resolve();
        }, 0);
      }
    });
    const all = await Promise.all(outcomes);
    return { done: all.filter((one) => one === 'done').length, refused: admission.stats().refused };
  };

  test('without a turn every caller is served: they queue where nothing counts them', async () => {
    const admission = createAdmission({ concurrent: 2, queue: 8, waitMs: 2000 });
    expect(await arrive(admission, 40)).toEqual({ done: 40, refused: 0 });
  });

  test('with a turn of the event loop the callers reach the queue, the rest is refused', async () => {
    const admission = createAdmission({
      concurrent: 2,
      queue: 8,
      waitMs: 2000,
      turn: () => new Promise((resolve) => setImmediate(resolve))
    });
    expect(await arrive(admission, 40)).toEqual({ done: 10, refused: 30 });
    expect(admission.stats()).toMatchObject({ running: 0, waiting: 0 });
  });

  describe('a caller that is gone (its signal aborts)', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    test('while it waits: it leaves the queue at once and never runs', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 1, waitMs: 1000 });
      const first = job();
      const running = admission.run(first.work);
      const gone = new AbortController();
      const work = vi.fn(() => 'for nobody');
      const left = admission.run(work, gone.signal).catch((err) => err);
      await tick();
      expect(admission.stats()).toEqual({ running: 1, waiting: 1, refused: 0, aborted: 0 });
      // the queue is full
      await expect(admission.run(() => 'x')).rejects.toBeInstanceOf(AdmissionError);
      gone.abort();
      expect(await left).toBeInstanceOf(AdmissionAborted);
      // its place in the queue is free without waiting for the running job or the time limit
      expect(admission.stats()).toEqual({ running: 1, waiting: 0, refused: 1, aborted: 1 });
      const next = admission.run(() => 'next');
      expect(admission.stats().waiting).toBe(1);
      first.finish('a');
      expect(await running).toBe('a');
      expect(await next).toBe('next');
      expect(work).not.toHaveBeenCalled();
      // neither its timer nor a second abort changes anything later
      await vi.advanceTimersByTimeAsync(2000);
      expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 1, aborted: 1 });
    });

    test('before it asks: refused without a slot or a place in the queue', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 1, waitMs: 1000 });
      const work = vi.fn();
      await expect(admission.run(work, AbortSignal.abort())).rejects.toBeInstanceOf(
        AdmissionAborted
      );
      expect(work).not.toHaveBeenCalled();
      expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 0, aborted: 1 });
    });

    test('between its slot and its start (the turn): not started, the slot goes on', async () => {
      let turned!: () => void;
      const admission = createAdmission({
        concurrent: 1,
        queue: 2,
        waitMs: 1000,
        turn: () => new Promise<void>((resolve) => (turned = resolve))
      });
      const gone = new AbortController();
      const work = vi.fn(() => 'for nobody');
      const left = admission.run(work, gone.signal).catch((err) => err);
      const next = admission.run(() => 'next');
      await tick();
      expect(admission.stats()).toMatchObject({ running: 1, waiting: 1 });
      // the connection is lost while the event loop turns
      gone.abort();
      turned();
      expect(await left).toBeInstanceOf(AdmissionAborted);
      expect(work).not.toHaveBeenCalled();
      await tick();
      turned();
      expect(await next).toBe('next');
      expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 0, aborted: 1 });
    });

    test('while it runs: the work ends, its slot is held until then', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 1, waitMs: 1000 });
      const gone = new AbortController();
      const first = job();
      const running = admission.run(first.work, gone.signal);
      const next = admission.run(() => 'next');
      await tick();
      gone.abort();
      await tick();
      // nothing interrupts a calculation: it still holds the slot
      expect(admission.stats()).toEqual({ running: 1, waiting: 1, refused: 0, aborted: 0 });
      first.finish('a');
      expect(await running).toBe('a');
      expect(await next).toBe('next');
    });

    test('a served job does not keep a listener on its signal', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 2, waitMs: 1000 });
      const gone = new AbortController();
      const remove = vi.spyOn(gone.signal, 'removeEventListener');
      const first = job();
      const running = admission.run(first.work);
      const waited = admission.run(() => 'served', gone.signal);
      first.finish('a');
      await running;
      expect(await waited).toBe('served');
      expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
      gone.abort();
      expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 0, aborted: 0 });
    });
  });

  /**
   * A batch of /api/taxes as the server runs it: a place in the budget of large bodies
   * (server/middleware/0.tax-map-body.ts), held around the admitted calculation
   * (server/api/taxes.post.ts), with the signal of the place as the caller of the admission.
   */
  describe('a large batch whose client disconnects', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const batch = (
      admission: ReturnType<typeof createAdmission>,
      place: UploadPlace,
      work: () => Promise<string> | string
    ) => place.hold(() => admission.run(work, place.signal)).catch((err) => err);
    const entered = (budget: ReturnType<typeof createUploadBudget>, client: string) => {
      const place = budget.enter(client);
      if (typeof place === 'string') throw new Error(`no place: ${place}`);
      return place;
    };

    test('while it is queued: the job is removed, never runs, and its place is free', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 4, waitMs: 2000 });
      const budget = createUploadBudget(2, 1);
      const first = job();
      const running = admission.run(first.work);
      const place = entered(budget, 'a');
      const work = vi.fn(() => 'for nobody');
      const outcome = batch(admission, place, work);
      await tick();
      expect(admission.stats()).toMatchObject({ running: 1, waiting: 1 });
      expect(budget.taken()).toBe(1);
      // the connection is lost: no response went out
      place.close(false);
      expect(await outcome).toBeInstanceOf(AdmissionAborted);
      expect(admission.stats()).toMatchObject({ running: 1, waiting: 0, aborted: 1 });
      expect(budget.taken()).toBe(0);
      // the same client is taken again at once
      expect(budget.enter('a')).toBeTypeOf('object');
      first.finish('a');
      await running;
      await vi.advanceTimersByTimeAsync(5000);
      expect(work).not.toHaveBeenCalled();
    });

    test('while it runs: the place is held until the calculation has settled', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 4, waitMs: 2000 });
      const budget = createUploadBudget(1, 1);
      const calculation = job();
      const place = entered(budget, 'a');
      const outcome = batch(admission, place, calculation.work);
      await tick();
      expect(admission.stats()).toMatchObject({ running: 1, waiting: 0 });
      place.close(false);
      await tick();
      // the inputs and the results are still in memory: no other body is taken meanwhile
      expect(budget.taken()).toBe(1);
      expect(budget.enter('b')).toBe('full');
      expect(budget.enter('a')).toBe('client');
      calculation.finish('done');
      expect(await outcome).toBe('done');
      expect(budget.taken()).toBe(0);
      expect(budget.enter('b')).toBeTypeOf('object');
    });

    test('a calculation that fails after the disconnect frees the place too', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 4, waitMs: 2000 });
      const budget = createUploadBudget(1, 1);
      const calculation = job();
      const place = entered(budget, 'a');
      const outcome = batch(admission, place, calculation.work);
      await tick();
      place.close(false);
      expect(budget.taken()).toBe(1);
      calculation.fail(new Error('broken'));
      expect(await outcome).toMatchObject({ message: 'broken' });
      expect(budget.taken()).toBe(0);
    });

    test('an answered batch holds its place until the response is out', async () => {
      const admission = createAdmission({ concurrent: 1, queue: 4, waitMs: 2000 });
      const budget = createUploadBudget(1, 1);
      const place = entered(budget, 'a');
      expect(await batch(admission, place, () => 'done')).toBe('done');
      // the results are being written
      expect(budget.taken()).toBe(1);
      expect(place.signal.aborted).toBe(false);
      place.close(true);
      expect(place.signal.aborted).toBe(false);
      expect(budget.taken()).toBe(0);
    });
  });
});
