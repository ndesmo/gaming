import type { FullConfig } from '@playwright/test';
import { join } from 'node:path';
import { assertServesBuild, REPO_ROOT } from '../../tools/port.mjs';

// Before any playtest: the server must serve this worktree's own fresh build, compared by the
// version.txt stamp each build writes (#70). A foreign or stale server fails the run here,
// instead of failing a test later with a confusing state (#185).
export default async function globalSetup(config: FullConfig): Promise<void> {
  const origin = String(config.projects[0].use.baseURL);
  const stamp = await assertServesBuild(origin, join(REPO_ROOT, 'dist-test'));
  console.log(`playtests: ${origin} serves build ${stamp}`);
}
