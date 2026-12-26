/**
 * Chat-attached files (`files` on execute_action / execute_batch) → Levea
 * storage, several at a time, within one tool call's time.
 */
import { importHostFile, type HostFile, type ImportedFile, type ProgressFn } from './client';

/** Copies running at once for one call. */
export const COPY_CONCURRENCY = 5;

/** What became of one attached file. `index` is its place in the user's list. */
export type AttachmentOutcome =
  | { index: number; name: string; state: 'done'; file: ImportedFile }
  /** Refused, or no usable link: nothing reached Levea. */
  | { index: number; name: string; state: 'failed'; reason: string }
  /** Time ran out before it was copied. */
  | { index: number; name: string; state: 'pending'; source: HostFile };

/** The name the user knows the file by, else its place in the list. */
function displayName(f: unknown, index: number): string {
  const name = f && typeof f === 'object' ? (f as HostFile).file_name : undefined;
  return typeof name === 'string' && name.trim() ? name.trim() : `file ${index + 1}`;
}

function usable(f: unknown): f is HostFile {
  return !!f && typeof f === 'object' && typeof (f as HostFile).download_url === 'string' && (f as HostFile).download_url.trim() !== '';
}

/**
 * The file as it is stored: a name another attachment of the call also has gets
 * its place in the list. Storage keys are upload time + name, so two "IMG.mov"
 * copied in the same millisecond would overwrite each other.
 */
function withOwnName(files: readonly unknown[], index: number): HostFile {
  const f = files[index] as HostFile;
  const own = displayName(f, index).toLowerCase();
  const shared = files.some((other, i) => i !== index && displayName(other, i).toLowerCase() === own);
  return shared ? { ...f, file_name: `${index + 1}-${displayName(f, index)}` } : f;
}

/**
 * Copy every file, COPY_CONCURRENCY at a time, until done or `budgetMs` is up.
 * Outcomes come back in the order the user gave, whatever finished first. A
 * host cancel rejects; one bad file never stops the others.
 */
export async function copyAttachments(
  files: readonly unknown[],
  opts: { budgetMs: number; signal?: AbortSignal; progress?: ProgressFn },
): Promise<AttachmentOutcome[]> {
  const outcomes: AttachmentOutcome[] = files.map((f, index) => usable(f)
    ? { index, name: displayName(f, index), state: 'pending', source: f }
    : { index, name: displayName(f, index), state: 'failed', reason: 'it came without a download_url' });
  const queue = outcomes.filter((o) => o.state === 'pending').map((o) => o.index);
  const total = files.length;
  let copied = 0;
  let stopped = false;
  // One controller per running copy: 100 files never pile listeners onto the host's one signal.
  const running = new Set<AbortController>();
  let stop: () => void = () => undefined;
  const stopSignal = new Promise<void>((resolve) => {
    stop = () => {
      stopped = true;
      for (const c of running) c.abort();
      resolve();
    };
  });

  const worker = async (): Promise<void> => {
    while (!stopped) {
      const index = queue.shift();
      if (index === undefined) return;
      const controller = new AbortController();
      running.add(controller);
      let outcome: AttachmentOutcome;
      const name = outcomes[index].name;
      try {
        const file = await importHostFile(withOwnName(files, index), controller.signal);
        outcome = { index, name, state: 'done', file };
      } catch (err) {
        outcome = { index, name, state: 'failed', reason: err instanceof Error ? err.message : String(err) };
      } finally {
        running.delete(controller);
      }
      // A copy the clock cut short is unfinished, not failed.
      if (stopped) return;
      outcomes[index] = outcome;
      if (outcome.state === 'done' && outcome.file.copied) copied++;
      opts.progress?.(`copied ${copied} of ${total}`);
    }
  };

  const timer = setTimeout(() => stop(), opts.budgetMs);
  const onHostAbort = () => stop();
  if (opts.signal?.aborted) stop();
  else opts.signal?.addEventListener('abort', onHostAbort, { once: true });
  try {
    opts.progress?.(`copied 0 of ${total}`);
    const workers = Promise.all(Array.from({ length: Math.min(COPY_CONCURRENCY, queue.length) }, worker));
    await Promise.race([workers, stopSignal]);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onHostAbort);
  }
  if (opts.signal?.aborted) throw new Error('Cancelled by the client while copying the attached files; no edit was made.');
  // Copies the clock cut short may still settle: the caller gets a list nothing changes any more.
  return [...outcomes];
}
