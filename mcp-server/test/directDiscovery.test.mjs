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
  Object.assign(process.env, {LEVEA_API_URL:'http://test.invalid', LEVEA_API_KEY:'test', LEVEA_TELEMETRY:'off', LEVEA_ENABLE_AUTONOMOUS:''});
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
  const tool = (await client.listTools()).tools.find(t => t.name === 'search_tools');
  assert.ok(tool.inputSchema.properties.catalog.enum.includes('overview'));
  const page = {catalog:'actions',query:'slip',offset:2,limit:4};
  for (const args of [{},{catalog:'overview'},page]) {
    const r = await client.callTool({name:'search_tools',arguments:args});
    assert.ok(!r.isError, JSON.stringify(r));
  }
  assert.deepEqual(bodies.map(b => b.params), [{},{},page]);
  const script = args => client.callTool({name:'run_script',arguments:{project_id:'project', ...args}});
  const code = 'for (const c of timeline.clips) edit("UPDATE_LAYER", {layer_id:c.id,properties:{opacity:1}})';
  const plan = {mode:'plan', code};
  const apply = {mode:'apply',plan_id:'reviewed',base_revision:0};
  assert.ok(!(await script(plan)).isError);
  assert.ok(!(await script(apply)).isError);
  for (const invalid of [{...apply,code}, {...apply,inputs:{}}, {mode:'apply',plan_id:'reviewed'}, {mode:'plan'}]) {
    assert.ok((await script(invalid)).isError);
  }
  assert.deepEqual(bodies.slice(3).map(b => [b.tool,b.projectId,b.params]), [
    ['run_script','project',plan], ['run_script','project',apply]
  ]);
});
