#!/usr/bin/env node
// Prints a Markdown changelog of the MCP tool surface: the committed snapshot
// (mcp-server/surface/) compared with the snapshot at a git ref.
//
//   node scripts/surface-changelog.mjs            vs. origin/main (falls back to main, then HEAD)
//   node scripts/surface-changelog.mjs v0.8.4     vs. any ref
//
// Paste the output into mcp-server/CHANGELOG.md. A ref without a snapshot
// (before surface/ existed) is reported as such.

import { execFileSync } from 'node:child_process';
import { ROOT, loadSurface } from './surface-config.mjs';

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const refArg = process.argv[2];
const ref = refArg ?? ['origin/main', 'main', 'HEAD'].find((r) => { try { git('rev-parse', '--verify', r); return true; } catch { return false; } });
const show = (rel) => { try { return git('show', `${ref}:mcp-server/surface/${rel}`); } catch { return null; } };

const now = loadSurface();
const beforeText = show('index.json');
if (!beforeText) {
  console.log(`No tool snapshot at ${ref} (mcp-server/surface/index.json); nothing to compare. Current: levea-mcp-server ${now.version}, ${now.defaultNames.length} tools.`);
  process.exit(0);
}
const before = JSON.parse(beforeText);
const out = [`### Tool surface: ${before.version} (${ref}) → ${now.version}`];
let changes = 0;
for (const [mode, m] of Object.entries(now.index.modes)) {
  const b = before.modes?.[mode];
  // Tools only an older snapshot's opt-in mode listed are gone too.
  if (b && mode === 'default') {
    const listed = new Set(m.tools.map((t) => t.name));
    for (const [om, ov] of Object.entries(before.modes ?? {})) {
      if (om === mode) continue;
      for (const t of ov.tools ?? []) if (!listed.has(t.name) && !b.tools.some((x) => x.name === t.name)) b.tools.push(t);
    }
  }
  const lines = [];
  const bTools = new Map((b?.tools ?? []).map((t) => [t.name, t]));
  const nTools = new Map(m.tools.map((t) => [t.name, t]));
  for (const [n] of nTools) if (!bTools.has(n)) lines.push(`- Added \`${n}\`.`);
  for (const [n] of bTools) if (!nTools.has(n)) lines.push(`- Removed \`${n}\`.`);
  for (const [n, t] of nTools) {
    const o = bTools.get(n);
    if (!o) continue;
    const what = [];
    if (o.descriptionSha256 !== t.descriptionSha256) what.push('description');
    if (o.inputSchemaSha256 !== t.inputSchemaSha256) what.push('input schema');
    if (JSON.stringify(o.annotations) !== JSON.stringify(t.annotations)) what.push(`annotations (${JSON.stringify(o.annotations)} → ${JSON.stringify(t.annotations)})`);
    if (o.title !== t.title) what.push(`title ("${o.title}" → "${t.title}")`);
    if (what.length) lines.push(`- \`${n}\`: ${what.join(', ')} changed.`);
  }
  const order = (x) => x.map((t) => t.name).join(',');
  if (b && order(b.tools.filter((t) => nTools.has(t.name))) !== order(m.tools.filter((t) => bTools.has(t.name)))) lines.push('- tools/list order changed.');
  if (b && b.instructionsSha256 !== m.instructionsSha256) lines.push('- `initialize` instructions changed.');
  if (b && b.count !== m.count) lines.push(`- ${b.count} → ${m.count} tools.`);
  if (lines.length) {
    changes += lines.length;
    out.push('', `**${mode === 'default' ? 'Hosted endpoint and npx' : mode}**`, ...lines);
  }
}
if (!changes) out.push('', 'No tool-surface changes.');
console.log(out.join('\n'));
