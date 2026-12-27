import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {PassThrough, Readable} from 'node:stream';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createLeveaMcpServer} from '../dist/server.js';

for (const hosted of [true, false]) test('direct discovery, hosted=' + hosted, async t => {
  const saved = {...process.env};
  t.after(() => { process.env = saved; });
  Object.assign(process.env, {LEVEA_API_URL:'http://test.invalid', LEVEA_API_KEY:'test', LEVEA_TELEMETRY:'off'});
  const bodies = [];
  t.mock.method(http, 'request', (_url, _opts, cb) => {
    const req = new PassThrough();
    req.setTimeout = () => req;
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      bodies.push(JSON.parse(body));
      cb(Object.assign(Readable.from([Buffer.from('{"success":true,"overview":true}')]), {statusCode:200,headers:{}}));
    });
    return req;
  });
  const [a,b] = InMemoryTransport.createLinkedPair();
  const server = createLeveaMcpServer({hosted});
  const client = new Client({name:'discovery-test',version:'1'});
  t.after(async () => { await client.close(); await server.close(); });
  await server.connect(b);
  await client.connect(a);
  assert.match(client.getInstructions(), /FINAL_DELIVERY_CHECK/);
  // The user's own files come before the brief, early enough for hosts that truncate the instructions.
  const lines = client.getInstructions().split('\n');
  const filesFirst = lines.findIndex(l => l.startsWith('User files first:'));
  assert.equal(filesFirst, 1);
  for (const part of ['EVERY file', '`files`', 'asset_upload_url', 'older library assets']) assert.ok(lines[filesFirst].includes(part), part);
  const tool = (await client.listTools()).tools.find(t => t.name === 'search_tools');
  assert.ok(tool.inputSchema.properties.catalog.enum.includes('overview'));
  const page = {catalog:'actions',query:'slip',offset:2,limit:4};
  for (const args of [{},{catalog:'overview'},page]) {
    const r = await client.callTool({name:'search_tools',arguments:args});
    assert.ok(!r.isError, JSON.stringify(r));
  }
  assert.deepEqual(bodies.map(b => b.params), [{},{},page]);
});

test('caption discovery forwards collection and filters mixed replies from older servers', async t => {
  const saved = {...process.env};
  t.after(() => { process.env = saved; });
  Object.assign(process.env, {LEVEA_API_URL:'http://test.invalid', LEVEA_API_KEY:'test', LEVEA_TELEMETRY:'off'});
  const urls = [];
  t.mock.method(http, 'request', (url, _opts, cb) => {
    urls.push(new URL(url));
    const req = new PassThrough();
    req.setTimeout = () => req;
    req.on('finish', () => {
      const templates = ['primary','legacy','saved'].map(collection => ({collection,slug:collection+'-design'}));
      cb(Object.assign(Readable.from([Buffer.from(JSON.stringify({success:true,templates}))]), {statusCode:200,headers:{}}));
    });
    return req;
  });
  const [a,b] = InMemoryTransport.createLinkedPair();
  const server = createLeveaMcpServer({hosted:true});
  const client = new Client({name:'caption-discovery',version:'1'});
  t.after(async () => { await client.close(); await server.close(); });
  await server.connect(b);
  await client.connect(a);
  for (const args of [{}, {collection:'legacy'}, {collection:'saved',project_id:'a & b'}]) {
    const result = await client.callTool({name:'list_caption_templates',arguments:args});
    assert.ok(!result.isError, JSON.stringify(result));
    const expected = args.collection ?? 'primary';
    assert.equal(urls.at(-1).searchParams.get('collection'), expected);
    assert.equal(urls.at(-1).searchParams.get('projectId'), args.project_id ?? null);
    for (const key of ['primary','legacy','saved']) assert.equal(JSON.stringify(result).includes(key+'-design'), key === expected);
  }
});
