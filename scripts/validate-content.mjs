// Checks every pack listed in the manifest: run before publishing new content.
import { readFileSync } from 'node:fs';
const root = new URL('../public/content/', import.meta.url);
const m = JSON.parse(readFileSync(new URL('manifest.json', root)));
const ids = new Set();
let errors = 0, total = 0;
const fail = (msg) => { errors++; console.error('✕', msg); };
for (const ref of m.packs) {
  const p = JSON.parse(readFileSync(new URL(ref.file, root)));
  if (p.id !== ref.id) fail(`${ref.file}: id ${p.id} != manifest ${ref.id}`);
  for (const q of p.questions) {
    total++;
    if (ids.has(q.id)) fail(`duplicate id ${q.id}`);
    ids.add(q.id);
    if (!q.q || !q.explain) fail(`${q.id}: missing q/explain`);
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) fail(`${q.id}: needs 2-4 options`);
    if (new Set(q.options).size !== q.options.length) fail(`${q.id}: duplicate options`);
    if (!(q.answer >= 0 && q.answer < q.options.length)) fail(`${q.id}: bad answer index`);
  }
}
for (const e of m.exams) for (const pid of e.packs) if (!m.packs.some((p) => p.id === pid)) fail(`exam ${e.id}: unknown pack ${pid}`);
console.log(errors ? `${errors} problem(s)` : `OK: ${m.packs.length} packs, ${total} questions`);
process.exit(errors ? 1 : 0);
