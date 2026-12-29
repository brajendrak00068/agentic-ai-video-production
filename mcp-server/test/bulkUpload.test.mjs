// Many files at once: asset_upload_url `files` / `confirm`, and chat attachments
// (`files` on execute_batch) copied several at a time. Downloads are stubbed at
// https.get; everything else goes to a local backend. Runs against the built
// package: `npm run build && npm test`.
import { test, before, after, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const BUFFER_BOUND = 1000;
let backend; let base; let client; let server;
/** Requests the backend got, and how it answers upload-url. */
let calls; let uploadUrl; let puts;
let active; let peak;

/** One link per single-file request, as the backend answers today. */
const oneLink = (body) => ({ success: true, uploadUrl: `${base}/put/${body.fileName}`, fileUrl: `https://cdn.example/${body.fileName}` });

before(async () => {
  backend = http.createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    if (req.method === 'PUT') { puts.push({ path: req.url, bytes: raw.length }); active--; res.end(); return; }
    const body = JSON.parse(raw);
    calls.push({ path: req.url, body });
    const answer = req.url.endsWith('/assets/upload-url') ? uploadUrl(body) : { success: true, projectId: 'p1' };
    res.writeHead(answer.httpStatus || 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer));
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${backend.address().port}`;
  // Read once when the package loads: a 3 s call, so copying gets 1.5 s.
  Object.assign(process.env, { LEVEA_API_URL: base, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', LEVEA_REQUEST_TIMEOUT_MS: '3000', LEVEA_IMPORT_BUFFER_BYTES: String(BUFFER_BOUND) });
  const { createLeveaMcpServer } = await import('../dist/server.js');
  server = createLeveaMcpServer({ hosted: true });
  client = new Client({ name: 'bulk-test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  // The file's link says how its download behaves: ?ms= delay, ?status=, ?bytes= without a declared size, ?hang.
  mock.method(https, 'get', (u, _opts, cb) => {
    const req = new EventEmitter();
    req.setTimeout = () => req;
    req.destroy = (err) => { clearTimeout(timer); if (err) req.emit('error', err); return req; };
    const q = u.searchParams;
    active++;
    peak = Math.max(peak, active);
    const timer = setTimeout(() => {
      if (q.has('hang')) return;
      const res = new PassThrough();
      res.statusCode = Number(q.get('status')) || 200;
      if (res.statusCode !== 200) active--;
      const bytes = Number(q.get('bytes')) || 10;
      res.headers = { 'content-type': 'video/mp4', ...(q.has('bytes') ? {} : { 'content-length': String(bytes) }) };
      cb(res);
      res.end(Buffer.alloc(bytes, 'x'));
    }, Number(q.get('ms')) || 0);
    return req;
  });
});
after(async () => { mock.restoreAll(); await client.close(); await server.close(); backend.closeAllConnections(); backend.close(); });
beforeEach(() => { calls = []; puts = []; uploadUrl = oneLink; active = 0; peak = 0; });

const file = (name, query = '', mime = 'video/mp4') => ({ download_url: `https://files.example/${name}?${query}`, file_id: `id-${name}`, file_name: name, mime_type: mime });
const batch = (files, extra = {}, opts) => client.callTool({ name: 'execute_batch', arguments: { steps: [{ action: 'QUERY_PROPERTIES', params: {} }], files, ...extra } }, undefined, opts);
const upload = (args) => client.callTool({ name: 'asset_upload_url', arguments: args });
const textOf = (r) => r.content.map((c) => c.text).join('\n');
const executed = () => calls.filter((c) => c.path.endsWith('/execute'));

test('attachments keep the user\'s order, run at most 5 at a time and report copied N of M', async () => {
  // The later a file is in the list, the sooner its download answers.
  const files = Array.from({ length: 12 }, (_, i) => i === 0 ? file('logo.png', 'ms=80', 'image/png') : file(`c${i}.mp4`, `ms=${120 - i * 10}`));
  const lines = [];
  const r = await batch(files, {}, { onprogress: (p) => lines.push(p.message) });
  assert.ok(!r.isError, textOf(r));
  assert.equal(peak, 5);
  const { params } = executed()[0].body;
  assert.equal(params.video_url, 'https://cdn.example/c1.mp4');
  assert.deepEqual(params.assets.map((x) => x.url), ['logo.png', ...Array.from({ length: 10 }, (_, i) => `c${i + 2}.mp4`)].map((n) => `https://cdn.example/${n}`));
  assert.equal(params.files, undefined);
  assert.ok(lines.includes('copied 12 of 12'), lines.join(' | '));
  assert.equal(r.structuredContent.attached_files.copied, 12);
  assert.deepEqual(r.structuredContent.attached_files.continue_with, { video_url: params.video_url, assets: params.assets });
});

test('a file that fails is named, and the others still arrive', async () => {
  const r = await batch([file('a.mp4'), file('gone.mp4', 'status=403'), { file_id: 'x', file_name: 'nolink.mp4' }, { ...file('inside.mp4'), download_url: 'https://127.0.0.1/inside.mp4' }, file('b.mp4')]);
  const report = r.structuredContent.attached_files;
  assert.equal(report.expected, 5);
  assert.equal(report.copied, 2);
  assert.deepEqual(report.failed.map((f) => [f.name, f.link_passed_on]), [['gone.mp4', true], ['nolink.mp4', false], ['inside.mp4', false]]);
  for (const name of ['copied 2 of 5', 'gone.mp4', 'nolink.mp4', 'inside.mp4']) assert.ok(textOf(r).includes(name), name);
  // A refused address never reaches the backend.
  assert.ok(!JSON.stringify(executed()[0].body).includes('127.0.0.1/inside'));
});

test('attachments with the same name are stored under their own names', async () => {
  await batch([file('IMG.mov'), file('IMG.mov'), file('other.mov')]);
  assert.deepEqual(puts.map((p) => p.path).sort(), ['/put/1-IMG.mov', '/put/2-IMG.mov', '/put/other.mov']);
});

test('an attached deck is never media: it fills the slides_url of the IMPORT_SLIDES steps that have no link', async () => {
  const pptx = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const r = await batch([file('lesson.pptx', '', pptx), file('teacher.mp4'), file('notes.pdf', '', 'application/octet-stream')], { steps: undefined, actions: [
    { action: 'IMPORT_SLIDES', params: { slide_numbers: [1, 2] } },
    { action: 'IMPORT_SLIDES', params: { slides_url: 'https://docs.google.com/presentation/d/x/edit' } },
    { action: 'IMPORT_SLIDES', params: { slides_url: '/mnt/data/notes.pdf' } },
  ] });
  assert.ok(!r.isError, textOf(r));
  const { params } = executed()[0].body;
  assert.equal(params.video_url, 'https://cdn.example/teacher.mp4');
  assert.equal(params.assets, undefined);
  const sent = JSON.stringify(params);
  for (const want of ['"slides_url":"https://cdn.example/lesson.pptx"', '"slides_url":"https://docs.google.com/presentation/d/x/edit"', '"slides_url":"https://cdn.example/notes.pdf"']) assert.ok(sent.includes(want), `${want} in ${sent}`);
  assert.ok(!sent.includes('/mnt/data'));
  assert.deepEqual(r.structuredContent.attached_files.continue_with.slides_urls, ['https://cdn.example/lesson.pptx', 'https://cdn.example/notes.pdf']);

  const one = await client.callTool({ name: 'execute_action', arguments: { action: 'IMPORT_SLIDES', action_params: { seconds_per_slide: 6 }, files: [file('lesson.pptx', '', pptx)] } });
  assert.ok(!one.isError, textOf(one));
  assert.deepEqual(executed()[1].body.params.action_params, { seconds_per_slide: 6, slides_url: 'https://cdn.example/lesson.pptx' });
});

test('no usable attachment: the edit does not run', async () => {
  const r = await batch([{ file_id: 'x', file_name: 'disk.mp4' }]);
  assert.equal(r.isError, true);
  assert.equal(r.structuredContent.failureCode, 'ATTACHMENTS_UNUSABLE');
  assert.equal(executed().length, 0);
});

test('out of time: the edit does not run, and the answer carries what is needed to go on', async () => {
  const r = await batch([file('intro.mp4', 'hang'), file('b.mp4'), file('c.mp4')]);
  const s = r.structuredContent;
  assert.equal(s.success, false);
  assert.equal(s.failureCode, 'ATTACHMENTS_INCOMPLETE');
  assert.equal(executed().length, 0);
  assert.deepEqual(s.attached_files.remaining, [{ index: 0, name: 'intro.mp4', file_id: 'id-intro.mp4' }]);
  // The user's first video is the one still missing: no later one takes its place.
  assert.equal(s.attached_files.continue_with.video_url, undefined);
  assert.deepEqual(s.attached_files.continue_with.assets.map((x) => x.url), ['https://cdn.example/b.mp4', 'https://cdn.example/c.mp4']);
  const next = await batch([file('intro.mp4')], s.attached_files.continue_with);
  assert.ok(!next.isError, textOf(next));
  assert.equal(executed()[0].body.params.video_url, 'https://cdn.example/intro.mp4');
  assert.equal(executed()[0].body.params.assets.length, 2);
});

test('a file too big for the whole time is handed over by its own link, so the call never loops', async () => {
  const big = file('big.mp4', 'hang');
  const r = await batch([big]);
  assert.equal(executed()[0].body.params.video_url, big.download_url);
  assert.equal(r.structuredContent.attached_files.failed[0].link_passed_on, true);
});

test('downloads without a size share one memory bound, and give it back', async () => {
  const over = await batch([file('a.mp4', 'bytes=600'), file('b.mp4', 'bytes=600')]);
  assert.equal(over.structuredContent.attached_files.copied, 1);
  assert.equal(over.structuredContent.attached_files.failed.length, 1);
  assert.deepEqual(puts.map((p) => p.bytes), [600]);
  const again = await batch([file('c.mp4', `bytes=${BUFFER_BOUND}`)]);
  assert.equal(again.structuredContent.attached_files.copied, 1);
});

test('asset_upload_url files: one entry per file, every link whole, a refused file named', async () => {
  const sig = 'f'.repeat(600);
  uploadUrl = ({ files }) => ({ success: true, count: files.length, uploads: files.map((f, index) => index === 7
    ? { index, fileName: f.fileName, success: false, code: 'UPLOAD_TOO_LARGE', error: 'too large' }
    : { index, fileName: f.fileName, success: true, uploadUrl: `https://s3.example/${index}?sig=${sig}`, fileUrl: `https://cdn.example/${f.fileName}` }) });
  const files = Array.from({ length: 100 }, (_, i) => ({ fileName: `c${i}.mp4`, fileSize: i + 1 }));
  const r = await upload({ files, projectId: 'p1' });
  assert.deepEqual(calls[0].body, { files, projectId: 'p1' });
  assert.equal(r.structuredContent.uploads.length, 100);
  assert.ok(r.content[0].text.includes('99 of 100 upload links ready; no link for: c7.mp4 (too large)'), r.content[0].text);
  for (const i of [0, 50, 99]) assert.ok(textOf(r).includes(`https://s3.example/${i}?sig=${sig}`), `link ${i} missing from the text`);
});

test('confirm says how many arrived and names the missing ones', async () => {
  const urls = Array.from({ length: 100 }, (_, i) => `https://cdn.example/c${i}.mp4`);
  const missing = [urls[3], urls[42]];
  uploadUrl = ({ fileUrls }) => ({ success: true, expected: 100, arrived: 98, files: fileUrls.map((fileUrl) => ({ fileUrl, arrived: !missing.includes(fileUrl) })), missing });
  const r = await upload({ action: 'confirm', fileUrls: urls });
  assert.deepEqual(calls[0].body, { action: 'confirm', fileUrls: urls });
  assert.ok(r.content[0].text.startsWith(`⚠️ 98 of 100 arrived, missing: ${missing.join(', ')}`), r.content[0].text);
  uploadUrl = () => ({ success: true, expected: 1, arrived: 1, files: [{ fileUrl: urls[0], arrived: true }], missing: [] });
  assert.equal((await upload({ action: 'confirm', fileUrls: [urls[0]] })).content[0].text, '✅ 1 of 1 arrived.');
});

test('a backend without the bulk forms is a typed error, never a success', async () => {
  // Today's backend ignores `files` and answers one link; it refuses an action it does not know.
  uploadUrl = (body) => body.action
    ? { httpStatus: 400, success: false, code: 'INVALID_UPLOAD_ACTION', error: 'action must be one of create, complete' }
    : oneLink({ fileName: 'upload.mp4' });
  const links = await upload({ files: [{ fileName: 'a.mp4' }, { fileName: 'b.mp4' }] });
  assert.equal(links.isError, true);
  assert.equal(links.structuredContent.code, 'BULK_UPLOAD_UNSUPPORTED');
  assert.ok(textOf(links).includes('one by one'));
  assert.ok(!textOf(links).includes('/put/upload.mp4'));
  const confirm = await upload({ action: 'confirm', fileUrls: ['https://cdn.example/a.mp4'] });
  assert.equal(confirm.isError, true);
  assert.equal(confirm.structuredContent.code, 'UPLOAD_CONFIRM_UNSUPPORTED');
});

test('bad bulk input is refused before any request', async () => {
  for (const args of [{ files: [] }, { files: Array.from({ length: 101 }, () => ({ fileName: 'a.mp4' })) }, { files: [{}] }, { files: [{ fileName: 'a.mp4' }], fileName: 'b.mp4' }, { files: [{ fileName: 'a.mp4' }], action: 'complete' }, { action: 'confirm' }, { action: 'confirm', fileUrls: [] }]) {
    assert.equal((await upload(args)).isError, true, JSON.stringify(args).slice(0, 80));
  }
  assert.equal(calls.length, 0);
});

test('the ChatGPT surface uploads attached files on their own: a URL each, no edit, and what is missing is named', async () => {
  const { createLeveaMcpServer } = await import('../dist/server.js');
  const own = createLeveaMcpServer({ hosted: true, surface: 'chatgpt' });
  const chat = new Client({ name: 'chatgpt-test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await own.connect(b);
  await chat.connect(a);
  const send = (files) => chat.callTool({ name: 'upload_attached_files', arguments: { files } });
  try {
    const r = await send([file('a.mp4'), file('gone.mp4', 'status=403'), file('logo.png', '', 'image/png')]);
    assert.ok(!r.isError, textOf(r));
    assert.deepEqual(r.structuredContent.uploaded, [
      { name: 'a.mp4', type: 'video', url: 'https://cdn.example/a.mp4' }, { name: 'logo.png', type: 'image', url: 'https://cdn.example/logo.png' },
    ]);
    assert.deepEqual(r.structuredContent.failed.map((f) => f.name), ['gone.mp4']);
    assert.ok(textOf(r).includes('gone.mp4'));
    assert.equal(executed().length, 0);
    assert.equal((await send([file('gone.mp4', 'status=403')])).isError, true);
  } finally {
    await chat.close();
    await own.close();
  }
});
