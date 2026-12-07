#!/usr/bin/env node
/**
 * Scaffold a new plugin from its template.
 *
 *   npm run new:stage <type>   → src/stages/<type>/  (from src/stages/_template)
 *   npm run new:theme <id>     → src/themes/<id>/    (from src/themes/_template)
 *
 * Copies the template folder and replaces the placeholder id "skeleton" (and
 * "Skeleton") with yours. Nothing else needs registering: plugins are
 * discovered automatically, and server.sql is picked up by db:bundle.
 *
 * Options: --root <dir>  scaffold into another checkout (used by the tests).
 */
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER = 'skeleton';
const ID_PATTERN = /^[a-z][a-z0-9_]{1,30}$/;
const KINDS = {
  stage: { dir: 'src/stages', noun: 'puzzle type', next: ['Edit index.ts (label, description, category), Player.tsx, Editor.tsx and server.sql.', 'npm run dev — the type appears under Stages → Add stage.', 'npm test — checks it against the plugin contract.'] },
  theme: { dir: 'src/themes', noun: 'style', next: ['Edit index.ts (label, description) and the components you need; delete the rest.', 'npm run dev — the style appears under Puzzles → New puzzle.', 'npm test — checks it against the plugin contract.'] },
};

/** "my_type" → "MyType" (used for component and interface names). */
const pascal = (id) => id.split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');

function fail(msg) {
  console.error(`\n  ✗ ${msg}\n`);
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function scaffold(kind, id, root) {
  const k = KINDS[kind];
  if (!k) fail(`Unknown kind "${kind}". Use "stage" or "theme".`);
  if (!id) fail(`Give the new ${k.noun} an id, e.g. npm run new:${kind} my_${kind}`);
  if (!ID_PATTERN.test(id)) fail(`"${id}" isn't a valid id: lower-case letters, digits and "_", starting with a letter (2–31 characters).`);
  if (id === PLACEHOLDER) fail(`"${PLACEHOLDER}" is the template's placeholder; pick another id.`);
  const from = join(root, k.dir, '_template');
  const to = join(root, k.dir, id);
  if (!existsSync(from)) fail(`Template not found: ${relative(root, from)}`);
  if (existsSync(to)) fail(`${relative(root, to)} already exists.`);

  // The template's README explains the template itself, so it stays behind.
  cpSync(from, to, { recursive: true, filter: (src) => !src.endsWith('README.md') });
  const Pascal = pascal(id);
  for (const file of walk(to)) {
    const text = readFileSync(file, 'utf8');
    const next = text.replaceAll(PLACEHOLDER, id).replaceAll(pascal(PLACEHOLDER), Pascal);
    if (next !== text) writeFileSync(file, next);
  }
  return { kind: k, to };
}

// Run as a script (not when imported by the tests).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const rootFlag = args.indexOf('--root');
  const root = rootFlag >= 0 ? resolve(args.splice(rootFlag, 2)[1]) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const [kind, id] = args;
  const { kind: k, to } = scaffold(kind, id, root);
  console.log(`\n  ✓ New ${k.noun} "${id}" in ${relative(root, to)}/\n`);
  k.next.forEach((line, i) => console.log(`    ${i + 1}. ${line}`));
  console.log('\n    Guide: docs/PLUGINS.md\n');
}
