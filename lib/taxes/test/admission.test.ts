import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AdmissionError, createAdmission } from '../admission';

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
    expect(admission.stats()).toEqual({ running: 2, waiting: 2, refused: 0 });
    jobs[1].finish('b');
    await tick();
    await tick();
    // the slot goes to the one that waited longest
    expect(started).toEqual([0, 1, 2]);
    jobs[0].finish('a');
    jobs[2].finish('c');
    jobs[3].finish('d');
    expect(await Promise.all(results)).toEqual(['a', 'b', 'c', 'd']);
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 0 });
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
    expect(admission.stats()).toEqual({ running: 1, waiting: 1, refused: 1 });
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
    expect(admission.stats()).toEqual({ running: 1, waiting: 0, refused: 1 });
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
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 1 });
    // the late timer of the refused job changes nothing
    await vi.advanceTimersByTimeAsync(1000);
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 1 });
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
    expect(admission.stats()).toEqual({ running: 0, waiting: 0, refused: 0 });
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
    expect(admission.stats()).toEqual({ running: 2, waiting: 8, refused: 90 });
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
});
