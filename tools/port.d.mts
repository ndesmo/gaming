export const REPO_ROOT: string;
export const PORT_BASE: number;
export const PORT_PAIRS: number;
export function fnv1a(s: string): number;
export function worktreePort(root?: string, env?: Record<string, string | undefined>): number;
export function diskStamp(outDir: string): string | null;
export function servedStamp(origin: string): Promise<string | null>;
export function assertServesBuild(origin: string, outDir: string): Promise<string>;
export const STAMP: RegExp;
