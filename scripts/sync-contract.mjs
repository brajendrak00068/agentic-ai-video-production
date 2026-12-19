#!/usr/bin/env node
// Propagates contract/edit-contract.json (the fields of the natural-language
// edit request of the ChatGPT action spec) to the specs that carry it.
//
//   node scripts/sync-contract.mjs          rewrite all generated copies
//   node scripts/sync-contract.mjs --check  exit 1 if any copy is stale (prepublish)
//
// Generated: the execute operation's params in the ChatGPT OpenAPI specs
// (chatgpt/openapi.json, LEVEA_CHATGPT_ACTION_SPEC.json). The MCP server, the
// OpenClaw plugin and the Hermes plugin no longer take an edit request: agents
// plan the edit and run it with the direct tools.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const SOURCE = 'contract/edit-contract.json';
const contractText = fs.readFileSync(path.join(ROOT, SOURCE), 'utf8');
const contract = JSON.parse(contractText);
const on = (surface) => contract.fields.filter((f) => f.surfaces.includes(surface));

const outputs = new Map(); // relative path -> expected content

// ChatGPT OpenAPI specs: params of the execute operation.
for (const file of ['chatgpt/openapi.json', 'LEVEA_CHATGPT_ACTION_SPEC.json']) {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  const op = spec.paths['/api/v1/misc/openclaw/v1/execute'].post;
  const params = op.requestBody.content['application/json'].schema.properties.params;
  const fields = on('openapi');
  params.properties = Object.fromEntries(fields.map((f) => [f.name, f.schema]));
  params.required = contract.required.filter((n) => fields.some((f) => f.name === n));
  outputs.set(file, `${JSON.stringify(spec, null, 2)}\n`);
}

// Write or check.
const stale = [];
for (const [file, content] of outputs) {
  const abs = path.join(ROOT, file);
  const current = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
  if (current === content) continue;
  stale.push(file);
  if (!CHECK) fs.writeFileSync(abs, content);
}
if (CHECK && stale.length) {
  console.error(`✗ edit contract out of sync. Run: node scripts/sync-contract.mjs\n  stale: ${stale.join(', ')}`);
  process.exit(1);
}
console.log(CHECK ? `✓ edit contract in sync (${outputs.size} files)` : `✓ synced ${stale.length} of ${outputs.size} files from ${SOURCE}`);
