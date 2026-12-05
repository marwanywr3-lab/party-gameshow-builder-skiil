#!/usr/bin/env node
// Validates a question bank before the game runs.
// Usage: node scripts/validate-questions.mjs path/to/questions.json
import { readFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateQuestion } from '../templates/shared/engine.js';

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/validate-questions.mjs <questions.json>');
  process.exit(2);
}

const ARABIC = /[؀-ۿ]/;
const errors = [];
const warnings = [];

let bank;
try {
  bank = JSON.parse(await readFile(resolve(target), 'utf8'));
} catch (err) {
  console.error(`Cannot read JSON: ${err.message}`);
  process.exit(1);
}

if (!Array.isArray(bank.questions) || bank.questions.length === 0) {
  errors.push('bank.questions must be a non-empty array');
}

const seen = new Set();
(bank.questions ?? []).forEach((q, i) => {
  const label = `#${i + 1} (${q?.id ?? 'no id'})`;
  for (const e of validateQuestion(q)) errors.push(`${label}: ${e}`);
  if (q?.id) {
    if (seen.has(q.id)) errors.push(`${label}: duplicate id`);
    seen.add(q.id);
  }
  if (Array.isArray(q?.choices)) {
    const unique = new Set(q.choices.map((c) => String(c).trim().toLowerCase()));
    if (unique.size !== q.choices.length) errors.push(`${label}: duplicate choices`);
  }
  if (q?.timeLimitMs !== undefined && (q.timeLimitMs < 3000 || q.timeLimitMs > 120000)) {
    warnings.push(`${label}: timeLimitMs outside 3s–120s`);
  }
  if (bank.rtl && q?.prompt && !ARABIC.test(q.prompt)) {
    warnings.push(`${label}: bank is RTL but prompt has no Arabic characters`);
  }
  if (q?.media && typeof q.media.src === 'string' && /^https?:\/\//.test(q.media.src)) {
    warnings.push(`${label}: external media URL, check licence and availability`);
  }
});

const summary = `${bank.questions?.length ?? 0} questions, ${errors.length} error(s), ${warnings.length} warning(s)`;
for (const w of warnings) console.warn(`warning: ${w}`);
for (const e of errors) console.error(`error: ${e}`);
console.log(summary);
process.exit(errors.length ? 1 : 0);
