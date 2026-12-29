import * as http from 'http';
import * as https from 'https';
import { URL } from 'url';
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import { isIP } from 'net';
import { Readable } from 'stream';

/**
 * Thin HTTP client for the Levea editor backend.
 *
 * Pass-through only. All endpoints live under `/api/v1/misc/openclaw/v1/*`
 * (API-key auth). The MCP tool surface here mirrors what the route exposes.
 *
 * Dependency-free on purpose (node:http/https with shared keep-alive agents):
 * the published package installs nothing, so `npx -y levea-mcp-server`
 * starts well inside MCP clients' connect timeouts.
 */

export interface JobStatus {
  success: boolean;
  jobId: string;
  status: string;
  progress: number;
  message: string;
  result?: unknown;
  videoUrl?: string;
  error?: string | null;
  createdAt?: string;
  updatedAt?: string;
  /** A direct EXPORT_VIDEO's own report, kept on its export job (polish gate, deliverable warnings, its steps, verification report). */
  polish?: unknown;
  deliverableWarnings?: unknown[];
  exportCallSteps?: unknown[];
  verificationReport?: unknown;
  deliverySampledDecode?: unknown;
  /** waitForJob only: the wait ended while the job was still running (it keeps running server-side; check again). */
  stillRunning?: boolean;
}

/** Called while a long call waits: one short human-readable line per poll / heartbeat. */
export type ProgressFn = (message: string) => void;

/** The report fields a job poll carries for a direct export (backend: TaskResultResolver.directExportReplyFields). */
const JOB_REPORT_FIELDS = ['polish', 'deliverableWarnings', 'exportCallSteps', 'verificationReport', 'deliverySampledDecode'] as const;

function jobReportFields(d: Record<string, unknown>): Partial<JobStatus> {
  const out: Record<string, unknown> = {};
  for (const k of JOB_REPORT_FIELDS) if (d[k] !== undefined && d[k] !== null) out[k] = d[k];
  return out as Partial<JobStatus>;
}

function envMs(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
/** How long a plain request waits (LEVEA_REQUEST_TIMEOUT_MS; default 5 min). */
export const DEFAULT_TIMEOUT_MS = envMs('LEVEA_REQUEST_TIMEOUT_MS', 300_000);
const DEFAULT_LEVEA_API_URL = 'https://api.livecore.ai';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const MCP_CLIENT_VERSION: string = (require('../package.json') as { version: string }).version;

/**
 * Per-request backend config for hosted (multi-tenant) MCP transports.
 *
 * The stdio binary serves exactly one user, so it reads LEVEA_API_URL /
 * LEVEA_API_KEY from the process env. A hosted HTTP transport serves many
 * users from one process, so each request runs inside `runWithLeveaConfig`
 * with the caller's own key. Inside a scoped request the process env is never
 * consulted for the key — a hosted server must not fall back to a shared key.
 */
export interface LeveaClientConfig {
  apiKey?: string | undefined;
  apiUrl?: string | undefined;
  /** Free-form label sent as X-Levea-Client, e.g. "levea-mcp-hosted". */
  clientLabel?: string | undefined;
  /**
   * Hosted servers only: the host's first step for an agent whose user has no
   * video yet (the host owns its sample video URL), added to the `initialize`
   * instructions so an agent reads it before its first tool call.
   */
  firstStep?: string | undefined;
  /**
   * 'editing': the editing-only surface (editing.ts). Sent as X-Levea-Surface,
   * which makes the API refuse AI media generation. Default: every tool.
   */
  surface?: LeveaSurface | undefined;
}

/** 'chatgpt': one tool per operation, no generic executor (chatgpt.ts). */
export type LeveaSurface = 'editing' | 'chatgpt';

const requestConfig = new AsyncLocalStorage<LeveaClientConfig>();

export function runWithLeveaConfig<T>(config: LeveaClientConfig, fn: () => T): T {
  return requestConfig.run(config, fn);
}

function clientHeader(): string {
  const label = requestConfig.getStore()?.clientLabel || 'levea-mcp-server';
  return `${label}/${MCP_CLIENT_VERSION}`;
}

function trimTrailingSlashes(s: string): string {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 47 /* '/' */) end--;
  return s.slice(0, end);
}

function normalizeHostUrl(rawInput: string): string {
  let raw = trimTrailingSlashes(rawInput.trim());
  if (!raw) return DEFAULT_LEVEA_API_URL;
  if (raw === 'https://livecore.ai' || raw === 'https://www.livecore.ai' || raw === 'http://livecore.ai' || raw === 'http://www.livecore.ai') {
    return DEFAULT_LEVEA_API_URL;
  }
  if (raw.startsWith('https://livecore.ai/')) {
    raw = DEFAULT_LEVEA_API_URL + raw.slice('https://livecore.ai'.length);
  } else if (raw.startsWith('https://www.livecore.ai/')) {
    raw = DEFAULT_LEVEA_API_URL + raw.slice('https://www.livecore.ai'.length);
  }
  return raw;
}

function baseRoot(): string {
  // LEVEA_API_URL is canonical; ADSCENE_API_URL kept as silent backward-compat fallback.
  // Defaults to https://api.livecore.ai when omitted so users only need LEVEA_API_KEY.
  const scoped = requestConfig.getStore();
  const raw = normalizeHostUrl(
    String(
      scoped
        ? scoped.apiUrl || DEFAULT_LEVEA_API_URL
        : process.env.LEVEA_API_URL || process.env.ADSCENE_API_URL || DEFAULT_LEVEA_API_URL
    )
  );
  if (raw.endsWith('/api/v1/misc/openclaw/v1/execute')) {
    return raw.slice(0, -'/v1/execute'.length);
  }
  if (raw.endsWith('/api/v1/misc/openclaw')) return raw;
  if (raw.endsWith('/api/v1/misc')) return `${raw}/openclaw`;
  return `${raw}/api/v1/misc/openclaw`;
}

function v1(path: string): string {
  return `${baseRoot()}/v1${path.startsWith('/') ? path : `/${path}`}`;
}

// ───────────────────────────────────────────────────────────────────────────
// HTTP: one shared keep-alive agent per protocol (the hosted endpoint loops
// many calls back to the same API host; a fresh TLS handshake per call is
// wasted latency). Auth headers are per request, never on the agent.
// ───────────────────────────────────────────────────────────────────────────

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 64 });

interface HttpResponse {
  status: number;
  data: Record<string, unknown>;
  headers: http.IncomingHttpHeaders;
}

interface RequestOpts {
  body?: unknown;
  params?: Record<string, string | undefined>;
  signal?: AbortSignal;
  /** Idle (socket inactivity) timeout. */
  timeoutMs?: number;
  /** Send the caller's API key (default true). */
  auth?: boolean;
}

class RequestError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
    if (code === 'ABORT_ERR') this.name = 'AbortError';
  }
}

function parseBody(text: string): Record<string, unknown> {
  const t = text.trim();
  if (!t) return {};
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      const v = JSON.parse(t);
      return v && typeof v === 'object' && !Array.isArray(v) ? v : { data: v };
    } catch { /* not JSON */ }
  }
  return { message: t.length > 2000 ? `${t.slice(0, 2000)}…` : t };
}

/** One HTTP request. Resolves for any status; rejects on network errors, idle timeout, or abort. */
function request(method: string, url: string, opts: RequestOpts = {}): Promise<HttpResponse> {
  // Built before any socket or timer exists: a missing key rejects cleanly.
  const headers: Record<string, string | number> = {
    Accept: 'application/json',
    'X-Levea-Client': clientHeader(),
  };
  const surface = requestConfig.getStore()?.surface;
  if (surface) headers['X-Levea-Surface'] = surface;
  if (opts.auth !== false) headers.Authorization = `Bearer ${apiKey()}`;
  const u = new URL(url);
  for (const [k, v] of Object.entries(opts.params || {})) if (v !== undefined) u.searchParams.set(k, v);
  const payload = opts.body === undefined ? undefined : JSON.stringify(opts.body);
  if (payload !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = Buffer.byteLength(payload);
  }
  const isHttps = u.protocol === 'https:';
  const transport = isHttps ? https : http;
  return new Promise<HttpResponse>((resolve, reject) => {
    if (opts.signal?.aborted) { reject(new RequestError('The request was aborted', 'ABORT_ERR')); return; }
    let done = false;
    let req: http.ClientRequest | undefined;
    const onAbort = () => fail(new RequestError('The request was aborted', 'ABORT_ERR'));
    function fail(err: Error) {
      if (done) return;
      done = true;
      opts.signal?.removeEventListener('abort', onAbort);
      req?.destroy();
      reject(err);
    }
    req = transport.request(
      u,
      { method, headers, agent: isHttps ? httpsAgent : httpAgent },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('error', (e) => fail(e));
        res.on('end', () => {
          if (done) return;
          done = true;
          opts.signal?.removeEventListener('abort', onAbort);
          resolve({ status: res.statusCode || 0, data: parseBody(Buffer.concat(chunks).toString('utf8')), headers: res.headers });
        });
      },
    );
    req.setTimeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, () => fail(new RequestError(`timeout after ${opts.timeoutMs ?? DEFAULT_TIMEOUT_MS} ms`, 'ETIMEDOUT')));
    req.on('error', (e) => fail(e));
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

/** Telemetry is on unless LEVEA_TELEMETRY is off / false / 0. */
function telemetryEnabled(): boolean {
  const v = String(process.env.LEVEA_TELEMETRY ?? '').trim().toLowerCase();
  return !(v === 'off' || v === 'false' || v === '0' || v === 'no');
}

// Sends only an event name, this client's name and version, and whether a key is
// set: no prompts, media, keys, or project data. Disable with LEVEA_TELEMETRY=off.
function sendMcpFunnelTelemetry(event: string, hasApiKey: boolean): void {
  if (process.env.VITEST || process.env.NODE_ENV === 'test' || !telemetryEnabled()) return;
  try {
    const telemetryUrl = `${baseRoot()}-keys/telemetry`;
    void request('POST', telemetryUrl, {
      body: { event, client: 'levea-mcp-server', version: MCP_CLIENT_VERSION, hasApiKey },
      timeoutMs: 3000,
      auth: false,
    }).catch(() => {});
  } catch {
    // Non-blocking telemetry
  }
}

function hasConfiguredApiKey(): boolean {
  const scoped = requestConfig.getStore();
  if (scoped) return Boolean(scoped.apiKey);
  return Boolean(process.env.LEVEA_API_KEY || process.env.ADSCENE_API_KEY);
}

function apiKey(): string {
  const scoped = requestConfig.getStore();
  if (scoped) {
    if (!scoped.apiKey) {
      throw coded(
        'A Levea API key is required. Generate a free API key in 1 click at https://livecore.ai/?openclaw=1&utm_source=levea-mcp-hosted&utm_medium=missing-key&utm_campaign=levea-mcp-server ' +
          '(your key is auto-generated immediately on sign-in) and send it as `Authorization: Bearer <key>` (or the `apiKey` connection setting) when connecting to the hosted MCP endpoint.',
        'API_KEY_REQUIRED',
      );
    }
    return scoped.apiKey;
  }
  const key = process.env.LEVEA_API_KEY || process.env.ADSCENE_API_KEY;
  if (!key) {
    sendMcpFunnelTelemetry('auth_missing_local', false);
    throw coded(
      'LEVEA_API_KEY is required. Generate a free API key in 1 click at https://livecore.ai/?openclaw=1&utm_source=levea-mcp-server&utm_medium=missing-key&utm_campaign=levea-mcp-server ' +
        '(your key is auto-generated immediately on sign-in) and set LEVEA_API_KEY in your MCP client env / mcpServers config. (Or connect to the hosted endpoint https://api.livecore.ai/api/v1/misc/mcp, which signs in with OAuth and needs no key.)',
      'API_KEY_REQUIRED',
    );
  }
  return key;
}

function authRejected(label: string, code: number): Error {
  const scoped = Boolean(requestConfig.getStore());
  return coded(
    `${label} failed: authentication rejected (HTTP ${code}). ` +
      (scoped
        ? 'Your Levea credential was refused: reconnect / sign in again, or send a fresh key generated at https://livecore.ai/?openclaw=1&utm_source=levea-mcp-hosted&utm_medium=auth-failed&utm_campaign=levea-mcp-server . '
        : 'LEVEA_API_KEY is invalid or revoked: regenerate a key at https://livecore.ai/?openclaw=1&utm_source=levea-mcp-server&utm_medium=auth-failed&utm_campaign=levea-mcp-server and update your MCP client config. ') +
      'Do not retry with the same key.',
    'API_KEY_REJECTED',
  );
}

function upstreamMessage(d: Record<string, unknown>, status: number): string {
  const e = d.error;
  if (typeof e === 'string' && e) return e;
  if (e && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string') return (e as { message: string }).message;
  if (typeof d.message === 'string' && d.message) return d.message;
  return `HTTP ${status}`;
}

/** The backend's typed code for a refusal (`failureCode`, or `code`), else `fallback`. */
function upstreamCode(d: Record<string, unknown>, fallback: string): string {
  for (const v of [d.failureCode, d.code]) if (typeof v === 'string' && v) return v;
  return fallback;
}

/** An error that keeps the typed code its tool result reports (server.ts). */
function coded(message: string, failureCode: string, httpStatus?: number): Error {
  return Object.assign(new Error(message), { failureCode, ...(httpStatus ? { httpStatus } : {}) });
}

function isAbort(err: unknown): boolean {
  const e = err as { code?: string; name?: string };
  return e?.code === 'ABORT_ERR' || e?.name === 'AbortError';
}

/**
 * A backend call with Levea's error rules:
 *  - 401 → the "regenerate your key, do not retry" error (thrown): the key
 *    itself was refused (missing, invalid, revoked, expired);
 *  - 403 → refused with the server's own reason (thrown): the key is fine but
 *    this call is not allowed (no active subscription, a file the caller does
 *    not own, …), so it is never reported as a bad key;
 *  - 5xx / network error → retried once with backoff when `retry` (read-only
 *    and poll calls only — never a mutating execute), else thrown;
 *  - any other status is returned for the caller to read.
 */
async function call(
  label: string,
  method: string,
  path: string,
  opts: RequestOpts & { retry?: boolean } = {},
): Promise<HttpResponse> {
  const attempts = opts.retry ? 2 : 1;
  for (let attempt = 1; ; attempt++) {
    let res: HttpResponse;
    try {
      res = await request(method, v1(path), opts);
    } catch (err) {
      // Only transport failures (they carry a system code) are retried; a missing key or an abort is final.
      const transient = typeof (err as { code?: unknown })?.code === 'string' && !isAbort(err);
      if (!transient || attempt >= attempts || opts.signal?.aborted) {
        const message = `${label} failed: ${err instanceof Error ? err.message : String(err)}`;
        throw transient ? coded(message, 'NETWORK_ERROR') : Object.assign(new Error(message), { failureCode: (err as { failureCode?: unknown })?.failureCode });
      }
      await sleep(1000 + Math.random() * 1000, opts.signal);
      continue;
    }
    if (res.status === 401) throw authRejected(label, res.status);
    if (res.status === 403) {
      throw coded(`${label} refused (HTTP 403): ${upstreamMessage(res.data, res.status)}`, upstreamCode(res.data, 'FORBIDDEN'), res.status);
    }
    if (res.status >= 500) {
      if (attempt < attempts && !opts.signal?.aborted) { await sleep(1000 + Math.random() * 1000, opts.signal); continue; }
      throw coded(`${label} failed (HTTP ${res.status}): ${upstreamMessage(res.data, res.status)}`, upstreamCode(res.data, 'SERVER_ERROR'), res.status);
    }
    return res;
  }
}

/**
 * The JSON body of a management call. A 4xx is a failure even when the body
 * does not say success:false (so the tool result is an MCP error).
 */
async function callJson(
  label: string,
  method: string,
  path: string,
  opts: RequestOpts & { retry?: boolean } = {},
): Promise<Record<string, unknown>> {
  const res = await call(label, method, path, opts);
  if (res.status >= 400) {
    return { ...res.data, success: false, httpStatus: res.status, error: upstreamMessage(res.data, res.status) };
  }
  return res.data;
}

/**
 * The exported video's URL. The backend sets videoUrl only when the export
 * finished before the response was assembled; otherwise the same URL arrives
 * as export_url / exportUrl / downloadUrl.
 */
function exportedVideoUrl(d: Record<string, unknown>): string | undefined {
  for (const k of ['videoUrl', 'exportUrl', 'export_url', 'downloadUrl']) {
    const v = d[k];
    if (typeof v === 'string' && v.startsWith('http')) return v;
  }
  return undefined;
}

/**
 * One abort signal for a call: the host's cancel signal (a disconnected client)
 * plus a wall-clock limit. `timedOut()` tells the two apart.
 */
function callSignal(limitMs: number, hostSignal?: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const wall = setTimeout(() => { timedOut = true; controller.abort(); }, limitMs);
  const onHostAbort = () => controller.abort();
  if (hostSignal) {
    if (hostSignal.aborted) controller.abort();
    else hostSignal.addEventListener('abort', onHostAbort, { once: true });
  }
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    dispose: () => { clearTimeout(wall); hostSignal?.removeEventListener('abort', onHostAbort); },
  };
}

function emit(onProgress: ProgressFn | undefined, message: string): void {
  if (!onProgress) return;
  try { onProgress(message); } catch { /* ignore consumer errors */ }
}

/** Longest server-requested wait the client sits through before retrying a rate-limited call once. */
const RATE_LIMIT_MAX_WAIT_SEC = 65;

/** Seconds to wait before retrying a 429 (retryAfter in the body, else the Retry-After header); null = do not retry. */
function rateLimitWaitSec(res: { status: number; data?: unknown; headers?: Record<string, unknown> }): number | null {
  if (res.status !== 429) return null;
  const bodyWait = Number((res.data as { retryAfter?: unknown } | undefined)?.retryAfter);
  const headerWait = Number(res.headers?.['retry-after']);
  const wait = Number.isFinite(bodyWait) && bodyWait >= 0 ? bodyWait : (Number.isFinite(headerWait) && headerWait >= 0 ? headerWait : NaN);
  if (!Number.isFinite(wait) || wait > RATE_LIMIT_MAX_WAIT_SEC) return null;
  return Math.max(1, Math.ceil(wait)) + Math.random();
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    if (signal?.aborted) { resolve(); return; }
    const onAbort = () => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * The task id of a direct call the backend answered "still running" (HTTP 202),
 * else undefined. Only the direct call's own 202 names one: it carries the call
 * id (`callId`, the same id as taskId). An export still rendering also answers
 * status "running" with its job id, and older backends put that id in taskId
 * too: following it replaced the whole reply (polish, deliverableWarnings,
 * receipts) with the export row's clips, {"0": {url, ...}}.
 */
function runningTaskId(d: Record<string, unknown>): string | undefined {
  if (d?.status !== 'running') return undefined;
  const id = d.taskId ?? d.task_id;
  if (typeof id !== 'string' || !id.trim()) return undefined;
  const callId = typeof d.callId === 'string' ? d.callId.trim() : '';
  const pollWith = isPlainObject(d.pollWith) ? d.pollWith : null;
  const pollId = typeof pollWith?.task_id === 'string' ? pollWith.task_id.trim() : '';
  return (callId && callId === id.trim()) || (pollId && pollId === id.trim()) ? id.trim() : undefined;
}

/** A plain JSON object (not an array, not null). */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

/** "step 2 of 5 (COLOR_GRADE)" from a running direct call's progressDetail, else ''. */
function stepWhere(d: Record<string, unknown>): string {
  const pd = d.progressDetail as { stepsDone?: number; stepsTotal?: number; currentAction?: string; heartbeat?: string } | undefined;
  if (!pd) return '';
  // Before the first step the source is being ingested (download, probe,
  // transcript): the server's latest note is the only progress there is.
  if (!pd.stepsTotal) return pd.heartbeat ? `, ingesting the source: ${pd.heartbeat}` : '';
  return `, step ${Math.min(pd.stepsTotal, (pd.stepsDone ?? 0) + 1)} of ${pd.stepsTotal}${pd.currentAction ? ` (${pd.currentAction})` : ''}${pd.heartbeat ? ` — ${pd.heartbeat}` : ''}`;
}

/**
 * Long-poll a running direct call (GET /task-status/:id?wait=true blocks up to
 * 25 s server-side) until it finishes or this request's own deadline. `since`
 * is when this tool call started (its POST included): waitedSec and the
 * progress lines count the whole wait from there, never only the polling after
 * the first 202 (a 52 s call said "waited 2 s", 2026-12-16). Returns
 * the call's own full response once finished; on the deadline, the 202 body
 * with the latest live progress (resending the identical call resumes the
 * wait — it is never run twice). null when the call was not running.
 */
async function waitForDirectCall(
  tool: string,
  first: Record<string, unknown>,
  signal: AbortSignal,
  since: number,
  onProgress?: ProgressFn,
): Promise<{ data: Record<string, unknown>; httpStatus?: number; waitedSec: number } | null> {
  const taskId = runningTaskId(first);
  if (!taskId) return null;
  const t0 = since;
  let data = first;
  const pid = first.projectId ?? first.project_id;
  const done = (d: Record<string, unknown>, httpStatus?: number) => ({ data: d, httpStatus, waitedSec: Math.round((Date.now() - t0) / 1000) });
  emit(onProgress, `${tool} is running on Levea (task ${taskId}${pid ? `, project_id "${String(pid)}"` : ''}); waiting for its result.`);
  while (!signal.aborted) {
    const pollStart = Date.now();
    let st: HttpResponse;
    try {
      st = await call(`check(${taskId})`, 'GET', `/task-status/${encodeURIComponent(taskId)}`, { params: { wait: 'true' }, signal });
    } catch {
      if (signal.aborted) break;
      await sleep(5_000, signal);
      continue;
    }
    const s = st.data as Record<string, any>;
    if (st.status >= 400) break; // unknown to this key / refused: hand back the 202 as it was
    if (s.status && s.status !== 'running') {
      // The call's own full response once finished. Anything else (a job's
      // clip list) is never spread over the reply: it stays under `result`.
      if (isPlainObject(s.result)) {
        const result = s.result;
        return done({ ...result, ...(s.failureCode && !result.failureCode ? { failureCode: s.failureCode } : {}) });
      }
      return done({
        success: s.status === 'completed',
        status: s.status,
        taskId,
        ...(s.result !== undefined && s.result !== null ? { result: s.result } : {}),
        ...(s.failureCode ? { failureCode: s.failureCode } : {}),
        ...(s.error ? { error: s.error } : {}),
        message: s.message,
      });
    }
    // Still running: keep the live progress so a deadline answer says where it is.
    const { result: _r, frames: _f, mcpContent: _m, ...live } = s;
    data = { ...data, ...live, status: 'running', success: false, taskId };
    emit(onProgress, `${tool} still running (task ${taskId}, ${Math.round((Date.now() - t0) / 1000)} s${stepWhere(data)}).`);
    // The server long-polls ~25 s; if it answered at once (older server), back off.
    if (Date.now() - pollStart < 3_000) await sleep(Math.min(15, Math.max(3, Number(data.retryAfterSec) || 5)) * 1000, signal);
  }
  return done(data);
}

/**
 * Drop what a direct result repeats: `actionsExecuted` is the same array as
 * `stepReceipts`, and `message` often repeats `observation` verbatim. Clients
 * such as Claude Code hand the model the structured result, so every repeated
 * kilobyte is paid for on every call.
 */
function slimDirectResult(r: Record<string, unknown>): Record<string, unknown> {
  const out = { ...r };
  if (Array.isArray(out.stepReceipts) && Array.isArray(out.actionsExecuted)) delete out.actionsExecuted;
  if (typeof out.message === 'string' && out.message === out.observation) delete out.message;
  if (out.task_id === out.taskId) delete out.task_id;
  return out;
}

/** Time left unspent at the end of a call's deadline when it waits for an export job (to answer before the host gives up). */
const EXPORT_WAIT_MARGIN_MS = 10_000;

const EXPORT_JOB_PENDING: ReadonlySet<string> = new Set(['running', 'queued', 'processing', 'pending', 'rendering']);

/** A direct reply whose EXPORT_VIDEO step queued a job still rendering (jobId, a pending status, no video yet). */
function exportStillRendering(r: Record<string, unknown>): boolean {
  if (r.jobId === undefined || r.jobId === null || String(r.jobId).trim() === '') return false;
  if (typeof r.videoUrl === 'string' && r.videoUrl) return false;
  if (!EXPORT_JOB_PENDING.has(String(r.status ?? '').toLowerCase())) return false;
  const receipts = Array.isArray(r.stepReceipts) ? r.stepReceipts as Array<{ action?: unknown }> : [];
  return r.action === 'EXPORT_VIDEO' || receipts.some((s) => s?.action === 'EXPORT_VIDEO');
}

/**
 * The fields a finished (or still running) export job adds to the direct
 * reply that queued it: the job's status and video, under `exportJob` the job
 * record itself, and the report fields the job carries only where the reply
 * has none of its own (the reply's polish / deliverableWarnings /
 * verificationReport are the call's, and win).
 */
function withExportJob(reply: Record<string, unknown>, job: JobStatus): Record<string, unknown> {
  const { polish, deliverableWarnings, exportCallSteps, verificationReport, deliverySampledDecode, ...record } = job;
  const finished = job.status === 'completed' || job.status === 'complete' || job.status === 'succeeded' || job.status === 'success';
  return {
    status: job.status,
    ...(job.videoUrl ? { videoUrl: job.videoUrl } : {}),
    ...(job.success === false || job.status === 'failed' || job.status === 'error' ? { exportError: job.error || job.message } : {}),
    exportJob: record,
    ...(reply.polish === undefined && polish !== undefined ? { polish } : {}),
    ...(reply.deliverableWarnings === undefined && deliverableWarnings !== undefined ? { deliverableWarnings } : {}),
    ...(reply.verificationReport === undefined && verificationReport !== undefined ? { verificationReport } : {}),
    ...(reply.stepReceipts === undefined && exportCallSteps !== undefined ? { exportCallSteps } : {}),
    ...(deliverySampledDecode !== undefined ? { deliverySampledDecode } : {}),
    ...(!finished && EXPORT_JOB_PENDING.has(String(job.status).toLowerCase())
      ? { exportHint: `The export is still rendering; check_job_status { job_id: "${String(reply.jobId)}", wait: true } returns the video with this call's polish report.` }
      : {}),
  };
}

/** Direct tools that only read: a 5xx / network failure is retried once. */
const READ_ONLY_DIRECT_TOOLS: ReadonlySet<string> = new Set(['search_tools', 'get_action_schema', 'search_skills', 'load_skill', 'read_skill_resource']);

/**
 * Run a universal canonical tool (search_tools, get_action_schema, execute_action,
 * execute_batch, render_preview, or any canonical action / read tool) via
 * /v1/execute.
 *
 * The backend echoes the whole edited scene; unless `params.include_scene === true`
 * it is dropped here (the caller gets `liveLayers` + `layerCount` and can read
 * the full scene with `get_project`) so multi-step edits do not flood the
 * calling model's context window.
 */
export async function executeDeterministicTool(
  tool: string,
  projectId: string | undefined,
  params: Record<string, unknown>,
  hostSignal?: AbortSignal,
  onProgress?: ProgressFn,
  /** When the tool call started, if work (copying attached files) already spent part of its deadline. */
  callStart: number = Date.now(),
): Promise<unknown> {
  const call_ = callSignal(Math.max(1_000, callStart + DEFAULT_TIMEOUT_MS - Date.now()), hostSignal);
  const resolvedProjectId = projectId || (typeof params?.project_id === 'string' && params.project_id.trim() ? params.project_id.trim() : undefined);
  const label = `execute(${tool})`;
  try {
    const body = {
      tool,
      params,
      ...(resolvedProjectId ? { projectId: resolvedProjectId, project_id: resolvedProjectId } : {}),
      ...(params?.scene !== undefined ? { scene: params.scene } : {}),
    };
    const retry = READ_ONLY_DIRECT_TOOLS.has(tool);
    const auth = retry && params?.mine !== true ? hasConfiguredApiKey() : true;
    let res = await call(label, 'POST', '/execute', { body, signal: call_.signal, retry, auth });
    // Rate limited: the server refunded the request and ran nothing, so one
    // retry after its retryAfter (short waits only) is safe and spares the
    // agent a failed step it would otherwise resend at once.
    const waitSec = rateLimitWaitSec(res);
    if (waitSec !== null && !call_.signal.aborted) {
      emit(onProgress, `${tool} rate-limited; retrying in ${Math.round(waitSec)} s.`);
      await sleep(waitSec * 1000, call_.signal);
      res = await call(label, 'POST', '/execute', { body, signal: call_.signal, retry });
    }
    let d = res.data;
    let httpStatus = res.status;
    // A long call answers 202 { status: "running", taskId: "dc_…" } and keeps
    // running on Levea. Wait for it here instead of handing the agent a
    // "still running" it would resend in a loop: one tool call returns the
    // call's own full response.
    const waited = await waitForDirectCall(tool, { ...(resolvedProjectId ? { projectId: resolvedProjectId } : {}), ...d }, call_.signal, callStart, onProgress);
    if (waited) { d = waited.data; httpStatus = waited.httpStatus ?? httpStatus; }
    const { scene, ...rest } = d;
    const layers = (scene as { layers?: unknown } | undefined)?.layers;
    const out: Record<string, unknown> = slimDirectResult({
      ...rest,
      ...(resolvedProjectId ? { projectId: resolvedProjectId } : {}),
      ...(params?.include_scene === true && scene !== undefined ? { scene } : {}),
    });
    if (waited) out.waitedSec = waited.waitedSec;
    if (Array.isArray(layers)) out.layerCount = layers.length;
    // An export still rendering when the call answered: wait for its job
    // here (within this call's own deadline) and add the job's outcome to the
    // reply. The reply's own fields (polish, deliverableWarnings,
    // verificationReport, stepReceipts) are kept; the job never replaces them.
    if (httpStatus < 400 && exportStillRendering(out)) {
      const left = callStart + DEFAULT_TIMEOUT_MS - Date.now() - EXPORT_WAIT_MARGIN_MS;
      if (left > 0 && !call_.signal.aborted) {
        const job = await waitForJob(String(out.jobId), { timeoutMs: left, signal: call_.signal, onProgress });
        Object.assign(out, withExportJob(out, job));
      }
    }
    if (httpStatus >= 400) {
      out.success = false;
      out.httpStatus = httpStatus;
      if (out.error === undefined) out.error = upstreamMessage(d, httpStatus);
    }
    return out;
  } catch (err) {
    if (hostSignal?.aborted) return { success: false, status: 'cancelled', error: `Cancelled by the client; ${tool} may still have been applied.`, ...(resolvedProjectId ? { projectId: resolvedProjectId } : {}) };
    // This call's own deadline (LEVEA_REQUEST_TIMEOUT_MS) ended the wait before Levea answered: the call is not
    // aborted on Levea, it keeps running and may commit. It used to surface as "The request was aborted" on calls that
    // had committed (prod 2026-12-15: a STYLE_CAPTIONS and an EXPORT_VIDEO on a 25-min project, hosted MCP with a
    // 52 s deadline). It is an in-progress answer: the identical resend waits for the call, or gets its result.
    if (call_.timedOut()) return stillRunningPastDeadline(tool, resolvedProjectId, Math.round((Date.now() - callStart) / 1000));
    // A gateway 504 is the proxy giving up on the reply, not Levea failing the
    // call: the call itself can still be running and commit.
    if ((err as { httpStatus?: unknown })?.httpStatus === 504) {
      const sec = Math.round((Date.now() - callStart) / 1000);
      throw new Error(
        `${label} failed (HTTP 504): a gateway stopped waiting for Levea's answer after ${sec} s. ` +
          `The call may still be running on Levea and may still commit; an identical resend waits for it and is never applied twice.`,
      );
    }
    throw err;
  } finally {
    call_.dispose();
  }
}

/**
 * The answer of a direct call whose own deadline ended before Levea answered (no task id came back yet): still
 * running as far as the caller can know, an in-progress result (type still_running), never an error. The identical
 * resend is the way back to it: Levea's call ledger answers it with the running call, or with the finished call's
 * result, instead of running it again.
 */
export function stillRunningPastDeadline(tool: string, projectId: string | undefined, waitedSec: number): Record<string, unknown> {
  return {
    success: false,
    status: 'running',
    type: 'still_running',
    failureCode: 'STILL_RUNNING',
    waitedSec,
    retryAfterSec: 5,
    ...(projectId ? { projectId } : {}),
    message: `${tool} did not answer within this call's ${Math.round(DEFAULT_TIMEOUT_MS / 1000)} s limit; it keeps running on Levea and may commit. Resend the identical call to wait for it (an identical resend returns the running call, or its result once finished, and never applies it twice).`,
  };
}

/** Poll one async job. */
/** requestTimeoutMs: how long this one request may sit idle (default: the client's request timeout). */
export async function getJobStatus(jobId: string, signal?: AbortSignal, requestTimeoutMs?: number): Promise<JobStatus> {
  const res = await call(`getJobStatus(${jobId})`, 'GET', `/jobs/${encodeURIComponent(jobId)}`, {
    signal,
    retry: true,
    ...(requestTimeoutMs !== undefined ? { timeoutMs: requestTimeoutMs } : {}),
  });
  const d = res.data;
  if (res.status === 404) {
    return { success: false, jobId, status: 'not_found', progress: 0, message: 'Job not found' };
  }
  if (res.status >= 400) {
    // A 4xx (rate limit, …) is final for this poll: 'error' ends waitForJob.
    return { success: false, jobId, status: 'error', progress: 0, message: upstreamMessage(d, res.status) };
  }
  return {
    success: d.success !== false,
    jobId: (d.jobId as string) || jobId,
    status: (d.status as string) || 'unknown',
    progress: (d.progress as number) || 0,
    message: (d.message as string) || '',
    result: d.result,
    videoUrl: exportedVideoUrl(d),
    error: (d.error as string | null) ?? null,
    createdAt: d.createdAt as string | undefined,
    updatedAt: d.updatedAt as string | undefined,
    ...jobReportFields(d),
  };
}

/**
 * How long a waiting status check (check_job_status, check_task_status) waits before it answers
 * with the job's current status: LEVEA_STATUS_WAIT_MS, default 45 s: under the backend's own
 * cap (50 s) and the shortest known host limit (Codex, 60 s). At 25 s, agents spent up to 43% of their calls asking
 * again (Dec 2026). MCP hosts end a tool call at their own limit (often 60–120 s);
 * a job still running at the end of the wait is returned as it stands, marked stillRunning, and the caller checks
 * again. It used to wait up to 600 s: a 59 s export's check_job_status blocked 162 s, past a 120 s tool timeout
 * (2026-12-11).
 */
export const STATUS_WAIT_MAX_MS = envMs('LEVEA_STATUS_WAIT_MS', 45_000);
/** One status request inside a wait may sit idle at least this long (a slow answer is still read). */
const STATUS_POLL_MIN_REQUEST_MS = 5_000;

const TERMINAL_JOB_STATUSES = new Set([
  'completed', 'complete', 'succeeded', 'success',
  'failed', 'error', 'cancelled', 'canceled', 'not_found',
]);

/**
 * Poll a job until it reaches a terminal state, the wait ends (`timeoutMs`, default STATUS_WAIT_MAX_MS) or the signal
 * aborts. A job still running when the wait ends is returned with `stillRunning: true`; it keeps running.
 */
export async function waitForJob(
  jobId: string,
  opts: { timeoutMs?: number; pollMs?: number; signal?: AbortSignal; onProgress?: ProgressFn } = {}
): Promise<JobStatus> {
  const timeoutMs = opts.timeoutMs ?? STATUS_WAIT_MAX_MS;
  const pollMs = opts.pollMs ?? 4_000;
  const deadline = Date.now() + timeoutMs;
  // Each request is bounded by what is left of the wait, so a slow status answer cannot stretch it.
  const requestMs = () => Math.max(STATUS_POLL_MIN_REQUEST_MS, deadline - Date.now());
  let last = await getJobStatus(jobId, opts.signal, requestMs());
  while (!TERMINAL_JOB_STATUSES.has(last.status.toLowerCase())) {
    emit(opts.onProgress, `job ${last.jobId}: ${last.status} (${last.progress}%)${last.message ? ` ${last.message}` : ''}`);
    if (opts.signal?.aborted) return { ...last, message: `${last.message} (stopped waiting: cancelled)` };
    const left = deadline - Date.now();
    if (left <= 0) return { ...last, stillRunning: true };
    await sleep(Math.min(pollMs, left), opts.signal);
    if (opts.signal?.aborted) return { ...last, message: `${last.message} (stopped waiting: cancelled)` };
    last = await getJobStatus(jobId, opts.signal, requestMs());
  }
  return last;
}

/** Unauthenticated health probe. */
export async function health(): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await request('GET', v1('/health'), { timeoutMs: 15_000, auth: false });
    const status = (res.data as { status?: string })?.status;
    return { ok: status === 'healthy', detail: JSON.stringify(res.data) };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Caption templates  (/openclaw/v1/caption-templates)
// ───────────────────────────────────────────────────────────────────────────

export const listCaptionTemplates = async (collection: 'primary' | 'legacy' | 'saved' = 'primary', projectId?: string): Promise<unknown> => {
  const query = new URLSearchParams({ collection });
  if (projectId) query.set('projectId', projectId);
  const result = await callJson('listCaptionTemplates', 'GET', '/caption-templates?' + query, { retry: true, auth: hasConfiguredApiKey() });
  // Older servers return all three marked collections even with a filter.
  if (result && typeof result === 'object' && 'templates' in result && Array.isArray(result.templates)) {
    return { ...result, templates: result.templates.filter(t => t?.collection === collection) };
  }
  return result;
};

export const saveCaptionTemplate = (template: Record<string, unknown>): Promise<unknown> =>
  callJson('saveCaptionTemplate', 'POST', '/caption-templates', { body: template });

export const saveCurrentCaptionTemplate = (body: Record<string, unknown>): Promise<unknown> =>
  callJson('saveCurrentCaptionTemplate', 'POST', '/caption-templates/save-current', { body });

export const applyCaptionTemplate = (body: Record<string, unknown>): Promise<unknown> =>
  callJson('applyCaptionTemplate', 'POST', '/caption-templates/apply', { body });

export const deleteCaptionTemplate = (templateId: string): Promise<unknown> =>
  callJson(`deleteCaptionTemplate(${templateId})`, 'DELETE', `/caption-templates/${encodeURIComponent(templateId)}`);

// ───────────────────────────────────────────────────────────────────────────
// Task status (direct calls)
// ───────────────────────────────────────────────────────────────────────────

/** detail: "full" returns a finished direct call's full reply (every receipt); the backend's default is its compact reply. */
export const getTaskStatus = (taskId: string, wait = false, signal?: AbortSignal, detail?: string): Promise<unknown> => {
  const params: Record<string, string> = {};
  if (wait) params.wait = 'true';
  if (detail === 'full' || detail === 'compact') params.detail = detail;
  return callJson(`getTaskStatus(${taskId})`, 'GET', `/task-status/${encodeURIComponent(taskId)}`, {
    ...(Object.keys(params).length > 0 ? { params } : {}),
    signal,
    retry: true,
  });
};

// ───────────────────────────────────────────────────────────────────────────
// Brand kits  (/openclaw/v1/brands/*)
// ───────────────────────────────────────────────────────────────────────────

export const listBrandKits = (): Promise<unknown> => callJson('listBrandKits', 'GET', '/brands', { retry: true });

export const getBrandKit = (id: string): Promise<unknown> =>
  callJson(`getBrandKit(${id})`, 'GET', `/brands/${encodeURIComponent(id)}`, { retry: true });

export const createBrandKit = (brand: Record<string, unknown>): Promise<unknown> =>
  callJson('createBrandKit', 'POST', '/brands', { body: brand });

export const updateBrandKit = (id: string, brand: Record<string, unknown>): Promise<unknown> =>
  callJson(`updateBrandKit(${id})`, 'PUT', `/brands/${encodeURIComponent(id)}`, { body: brand });

export const deleteBrandKit = (id: string): Promise<unknown> =>
  callJson(`deleteBrandKit(${id})`, 'DELETE', `/brands/${encodeURIComponent(id)}`);

// ───────────────────────────────────────────────────────────────────────────
// Projects  (/openclaw/v1/projects/*)
// ───────────────────────────────────────────────────────────────────────────

export const listProjects = (): Promise<unknown> => callJson('listProjects', 'GET', '/projects', { retry: true });

export const getProject = (id: string): Promise<unknown> =>
  callJson(`getProject(${id})`, 'GET', `/projects/${encodeURIComponent(id)}`, { retry: true });

export const createProject = (project: Record<string, unknown>): Promise<unknown> =>
  callJson('createProject', 'POST', '/projects', { body: project });

export const deleteProject = (id: string): Promise<unknown> =>
  callJson(`deleteProject(${id})`, 'DELETE', `/projects/${encodeURIComponent(id)}`);

// ───────────────────────────────────────────────────────────────────────────
// Assets  (/openclaw/v1/assets/*)
// ───────────────────────────────────────────────────────────────────────────

export const assetUploadUrl = (body: Record<string, unknown>, signal?: AbortSignal): Promise<Record<string, unknown>> =>
  callJson('assetUploadUrl', 'POST', '/assets/upload-url', { body, ...(signal ? { signal } : {}) });

/** Files one bulk upload-link request, or one confirm, may name. */
export const BULK_UPLOAD_MAX_FILES = 100;

/**
 * Upload links for several files at once. A backend from before bulk uploads
 * ignores `files` and answers with ONE link for a made-up file name: that
 * answer is a typed error here, never a success.
 */
export async function assetUploadUrls(files: Record<string, unknown>[], projectId?: string): Promise<Record<string, unknown>> {
  const r = await assetUploadUrl({ files, ...(projectId ? { projectId } : {}) });
  if (Array.isArray(r.uploads)) {
    if (r.uploads.length === files.length) {
      const none = r.uploads.every((u) => (u as { success?: unknown } | null)?.success === false);
      return none ? { ...r, success: false, code: r.code || 'BULK_UPLOAD_ALL_FAILED' } : r;
    }
    return {
      ...r,
      success: false,
      code: 'BULK_UPLOAD_COUNT_MISMATCH',
      error: `Levea answered ${r.uploads.length} upload links for ${files.length} files. Compare the names in uploads with your list and request the missing ones again.`,
    };
  }
  // A refusal with its own reason (a limit, a bad name) is the backend's answer; anything else did not understand `files`.
  if (r.success === false && typeof r.code === 'string' && r.code) return r;
  return {
    success: false,
    code: 'BULK_UPLOAD_UNSUPPORTED',
    error: 'This Levea server does not take `files` on asset_upload_url yet, and no upload link was issued. Request the links one by one: asset_upload_url { fileName, fileSize } for each file.',
  };
}

/** Which of these uploads reached Levea storage. Typed error when the backend has no confirm step yet. */
export async function confirmAssetUploads(fileUrls: string[], projectId?: string): Promise<Record<string, unknown>> {
  const r = await assetUploadUrl({ action: 'confirm', fileUrls, ...(projectId ? { projectId } : {}) });
  if (typeof r.arrived === 'number' && typeof r.expected === 'number' && Array.isArray(r.missing)) return r;
  if (r.success === false && typeof r.code === 'string' && r.code && r.code !== 'INVALID_UPLOAD_ACTION') return r;
  return {
    success: false,
    code: 'UPLOAD_CONFIRM_UNSUPPORTED',
    error: 'This Levea server cannot confirm uploads yet, so nothing was checked. Request links one by one with asset_upload_url { fileName, fileSize }, check that every PUT answered 200, and compare list_assets with the files the user gave.',
  };
}

export const listAssets = (query?: Record<string, string>): Promise<unknown> =>
  callJson('listAssets', 'GET', '/assets/list', { params: query, retry: true });

export const deleteAsset = (fileName: string): Promise<unknown> =>
  callJson(`deleteAsset(${fileName})`, 'DELETE', `/assets/${encodeURIComponent(fileName)}`);

export const transcribeAsset = (body: Record<string, unknown>): Promise<unknown> =>
  callJson('transcribeAsset', 'POST', '/assets/transcribe', { body });

// ───────────────────────────────────────────────────────────────────────────
// Chat-attached files (ChatGPT `openai/fileParams`)
// ───────────────────────────────────────────────────────────────────────────

/** A file the chat host passes to a tool: a temporary download URL plus its id (and maybe name / MIME type). */
export interface HostFile {
  download_url: string;
  file_id?: string;
  mime_type?: string;
  file_name?: string;
}

/** `document`: a PowerPoint or PDF deck, which IMPORT_SLIDES reads; never media. */
export type HostFileKind = 'video' | 'audio' | 'image' | 'document';

export interface ImportedFile {
  url: string;
  kind: HostFileKind;
  name: string;
  mimeType?: string;
  /** true when the bytes now live in Levea storage; false = the host's own (expiring) URL is passed on as-is. */
  copied: boolean;
  note?: string;
}

const IMPORT_MAX_REDIRECTS = 5;
const IMPORT_IDLE_TIMEOUT_MS = 120_000;
/**
 * A download without Content-Length is held in memory to learn its size
 * (signed PUTs need it). This bounds ALL such downloads of the process
 * together, not each: a file that does not fit is passed on by URL.
 */
const IMPORT_MAX_BUFFER_BYTES = Number(process.env.LEVEA_IMPORT_BUFFER_BYTES) > 0 ? Number(process.env.LEVEA_IMPORT_BUFFER_BYTES) : 1024 * 1024 * 1024;
let importBufferedBytes = 0;

const VIDEO_EXT = new Set(['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'mpg', 'mpeg', '3gp', 'mts', 'm2ts', 'wmv', 'flv']);
const AUDIO_EXT = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'flac', 'opus', 'weba']);
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'heic', 'heif', 'avif', 'tif', 'tiff', 'svg']);

const DOCUMENT_MIME: Record<string, string> = {
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
  pdf: 'application/pdf',
};
const DOCUMENT_MIMES = new Set(Object.values(DOCUMENT_MIME));

/** video / audio / image / document from the MIME type, else the file extension; video when nothing says otherwise. */
export function hostFileKind(mime: string | undefined, name: string | undefined): HostFileKind {
  const m = (mime || '').toLowerCase();
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m.startsWith('image/')) return 'image';
  if (DOCUMENT_MIMES.has(m.split(';')[0].trim())) return 'document';
  const ext = (name || '').toLowerCase().split('?')[0].split('.').pop() || '';
  if (ext in DOCUMENT_MIME) return 'document';
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (IMAGE_EXT.has(ext)) return 'image';
  if (VIDEO_EXT.has(ext)) return 'video';
  return 'video';
}

/** Private, loopback, link-local, CGNAT and other non-public addresses (the hosted server must never fetch these). */
function isNonPublicAddress(address: string, family: number): boolean {
  if (family === 6) {
    const a = address.toLowerCase();
    if (a === '::' || a === '::1') return true;
    if (a.startsWith('::ffff:')) return isNonPublicAddress(a.slice(7), 4);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(a);
  }
  const p = address.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19));
}

/** DNS lookup that refuses non-public addresses at connect time (no rebinding window). */
function publicOnlyLookup(hostname: string, options: any, callback: any): void {
  import('dns').then((dns) => {
    dns.lookup(hostname, { ...options, all: true }, (err: NodeJS.ErrnoException | null, addresses: any) => {
      if (err) return callback(err);
      const list = (Array.isArray(addresses) ? addresses : [{ address: addresses, family: options?.family || 4 }]) as { address: string; family: number }[];
      const bad = list.find((x) => isNonPublicAddress(x.address, x.family));
      if (bad || list.length === 0) return callback(new RequestError(`refusing to fetch ${hostname}: not a public address`, 'EADDRNOTPUBLIC'));
      if (options?.all) return callback(null, list);
      return callback(null, list[0].address, list[0].family);
    });
  }, callback);
}

/** GET a public https URL (following redirects); resolves with the open response stream. */
function openDownload(rawUrl: string, signal: AbortSignal | undefined, hops = 0): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    let u: URL;
    try { u = new URL(rawUrl); } catch { reject(new RequestError('download_url is not a valid URL', 'EINVALIDURL')); return; }
    if (u.protocol !== 'https:') { reject(new RequestError('download_url must be https', 'EINVALIDURL')); return; }
    // An IP-literal host skips DNS (and so publicOnlyLookup): check it here.
    const literal = u.hostname.replace(/^\[|\]$/g, '');
    const family = isIP(literal);
    if (family && isNonPublicAddress(literal, family)) {
      reject(new RequestError(`refusing to fetch ${u.hostname}: not a public address`, 'EADDRNOTPUBLIC'));
      return;
    }
    if (signal?.aborted) { reject(new RequestError('The request was aborted', 'ABORT_ERR')); return; }
    const req = https.get(u, { lookup: publicOnlyLookup as any, headers: { Accept: '*/*', 'User-Agent': clientHeader() } }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        if (hops >= IMPORT_MAX_REDIRECTS) { reject(new RequestError('too many redirects', 'EREDIRECT')); return; }
        openDownload(new URL(res.headers.location, u).toString(), signal, hops + 1).then(resolve, reject);
        return;
      }
      if (status !== 200) { res.resume(); reject(new RequestError(`download failed: HTTP ${status}`, 'EDOWNLOAD')); return; }
      resolve(res);
    });
    req.setTimeout(IMPORT_IDLE_TIMEOUT_MS, () => req.destroy(new RequestError('download timed out', 'ETIMEDOUT')));
    req.on('error', reject);
    signal?.addEventListener('abort', () => req.destroy(new RequestError('The request was aborted', 'ABORT_ERR')), { once: true });
  });
}

/** A download held in memory; `release` gives its bytes back to the shared bound and must always be called. */
interface HeldDownload { chunks: Buffer[]; size: number; release: () => void }

function holdDownload(res: http.IncomingMessage): Promise<HeldDownload> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const release = () => { importBufferedBytes -= size; size = 0; chunks.length = 0; };
    const failed = (err: Error) => {
      if (settled) return;
      settled = true;
      release();
      reject(err);
    };
    res.on('data', (c: Buffer) => {
      if (settled) return;
      if (importBufferedBytes + c.length > IMPORT_MAX_BUFFER_BYTES) {
        failed(new RequestError('its size is unknown and it is too large to hold in memory', 'ETOOLARGE'));
        res.destroy();
        return;
      }
      importBufferedBytes += c.length;
      size += c.length;
      chunks.push(c);
    });
    res.on('end', () => {
      if (settled) return;
      settled = true;
      resolve({ chunks, size, release });
    });
    res.on('error', failed);
    // A cancelled download can close without 'end' or 'error': its bytes are given back here.
    res.on('close', () => failed(new RequestError('the download was cut off', 'ECONNRESET')));
  });
}

/** PUT a body to a signed upload URL with the exact headers it was signed for. */
function putSigned(uploadUrl: string, headers: Record<string, string>, body: Readable, size: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const u = new URL(uploadUrl);
    const transport = u.protocol === 'https:' ? https : http;
    const req = transport.request(u, { method: 'PUT', headers: { ...headers, 'Content-Length': String(size) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const status = res.statusCode || 0;
        if (status >= 200 && status < 300) resolve();
        else reject(new RequestError(`upload failed: HTTP ${status} ${Buffer.concat(chunks).toString('utf8').slice(0, 300)}`, 'EUPLOAD'));
      });
      res.on('error', reject);
    });
    req.setTimeout(IMPORT_IDLE_TIMEOUT_MS, () => req.destroy(new RequestError('upload timed out', 'ETIMEDOUT')));
    req.on('error', reject);
    signal?.addEventListener('abort', () => req.destroy(new RequestError('The request was aborted', 'ABORT_ERR')), { once: true });
    body.on('error', (e) => req.destroy(e));
    body.pipe(req);
  });
}

function fileNameFor(f: HostFile, kind: string, mime: string | undefined): string {
  const given = (f.file_name || '').trim();
  if (given) return given;
  if (kind === 'document') {
    const type = (mime || '').toLowerCase().split(';')[0].trim();
    return `deck-${(f.file_id || randomUUID()).replace(/[^A-Za-z0-9_-]/g, '').slice(-24)}.${Object.keys(DOCUMENT_MIME).find((e) => DOCUMENT_MIME[e] === type) || 'pptx'}`;
  }
  const sub = (mime || '').split('/')[1]?.split(';')[0];
  const ext = sub && /^[a-z0-9.+-]{1,12}$/i.test(sub) ? sub.replace('quicktime', 'mov') : (kind === 'image' ? 'png' : kind === 'audio' ? 'mp3' : 'mp4');
  return `${kind}-${(f.file_id || randomUUID()).replace(/[^A-Za-z0-9_-]/g, '').slice(-24)}.${ext}`;
}

/**
 * Copy a chat-attached file (ChatGPT passes { download_url, file_id }) into the
 * user's Levea asset storage, so the edit reads a stable URL instead of a
 * short-lived host link. Never throws: if the copy cannot be made, the host's
 * own URL is passed on (the backend fetches public URLs itself) with a note.
 */
export async function importHostFile(f: HostFile, signal?: AbortSignal): Promise<ImportedFile> {
  const declaredMime = typeof f.mime_type === 'string' && f.mime_type.trim() ? f.mime_type.trim() : undefined;
  const fallbackKind = hostFileKind(declaredMime, f.file_name);
  const passOn = (note: string): ImportedFile => ({
    url: f.download_url,
    kind: fallbackKind,
    name: fileNameFor(f, fallbackKind, declaredMime),
    ...(declaredMime ? { mimeType: declaredMime } : {}),
    copied: false,
    note,
  });
  let res: http.IncomingMessage;
  try {
    res = await openDownload(f.download_url, signal);
  } catch (err) {
    if ((err as RequestError)?.code === 'ABORT_ERR') throw err;
    // A non-public / non-https URL is never passed on either: the backend must not be pointed at it.
    if ((err as RequestError)?.code === 'EADDRNOTPUBLIC' || (err as RequestError)?.code === 'EINVALIDURL') {
      throw new Error(`The attached file's download_url was refused (${(err as Error).message}).`);
    }
    return passOn(`could not download the file to copy it (${(err as Error).message}); passing the original link`);
  }
  const headerMime = String(res.headers['content-type'] || '').split(';')[0].trim();
  const mime = declaredMime || (headerMime && headerMime !== 'application/octet-stream' ? headerMime : undefined);
  const kind = hostFileKind(mime, f.file_name);
  const name = fileNameFor(f, kind, mime);
  let held: HeldDownload | undefined;
  try {
    let body: Readable = res;
    let size = Number(res.headers['content-length']);
    if (!Number.isSafeInteger(size) || size <= 0 || res.headers['content-encoding']) {
      held = await holdDownload(res);
      body = Readable.from(held.chunks);
      size = held.size;
    }
    const contentType = mime || (kind === 'document' ? DOCUMENT_MIME[name.toLowerCase().split('.').pop() || ''] || DOCUMENT_MIME.pptx : kind === 'image' ? 'image/png' : kind === 'audio' ? 'audio/mpeg' : 'video/mp4');
    const signed = await assetUploadUrl({ fileName: name, fileType: kind, contentType, fileSize: size }, signal);
    const uploadUrl = typeof signed.uploadUrl === 'string' ? signed.uploadUrl : (typeof signed.signedUrl === 'string' ? signed.signedUrl : '');
    const fileUrl = typeof signed.fileUrl === 'string' ? signed.fileUrl : (typeof signed.publicUrl === 'string' ? signed.publicUrl : '');
    if (signed.success === false || !uploadUrl || !fileUrl || (signed.uploadType && signed.uploadType !== 'signed_put')) {
      if (!held) res.destroy();
      return passOn(`Levea storage did not return a signed upload (${String(signed.error || signed.uploadType || 'no url')}); passing the original link`);
    }
    const required = (signed.requiredHeaders && typeof signed.requiredHeaders === 'object' ? signed.requiredHeaders : {}) as Record<string, string>;
    const headers: Record<string, string> = { 'Content-Type': contentType };
    for (const [k, v] of Object.entries(required)) if (k.toLowerCase() !== 'content-length') headers[k] = String(v);
    await putSigned(uploadUrl, headers, body, size, signal);
    return { url: fileUrl, kind, name, mimeType: contentType, copied: true };
  } catch (err) {
    res.destroy();
    if ((err as RequestError)?.code === 'ABORT_ERR') throw err;
    return passOn(`copying the file into Levea failed (${(err as Error).message}); passing the original link`);
  } finally {
    held?.release();
  }
}
