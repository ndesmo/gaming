/**
 * Validate everything under content/: schemas and cross-references. Run by CI and `npm run check`.
 *   npm run validate
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateContent } from '../src/content/validate.ts';

const root = join(import.meta.dirname, '..', 'content');
const load = (dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(root, dir, f), 'utf8')));
const problems = validateContent({
  regions: load('regions'), dialogue: load('dialogue'), cutscenes: load('cutscenes'),
  speakers: JSON.parse(readFileSync(join(root, 'speakers.json'), 'utf8')),
});
if (problems.length) {
  console.error(`content: ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log('content: valid');
