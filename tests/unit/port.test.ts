import { describe, expect, it } from 'vitest';
import { PORT_BASE, PORT_PAIRS, STAMP, worktreePort } from '../../tools/port.mjs';

// #70: worktrees must not share a playtest or capture port.
describe('worktreePort', () => {
  it('is stable, even and in range for a path, whatever its slashes or case', () => {
    const a = worktreePort('C:/gw/maker', {});
    expect(a).toBe(worktreePort('c:\\GW\\maker', {}));
    expect(a % 2).toBe(0);
    expect(a).toBeGreaterThanOrEqual(PORT_BASE);
    expect(a).toBeLessThan(PORT_BASE + 2 * PORT_PAIRS);
  });

  // This pins one layout (this machine's C:/gw/<role>), not anyone else's: for 7 worktrees over
  // 400 pairs a collision is about 5% likely, and STUDIO_PORT is the way out (critic, #202).
  it('gives the studio role worktrees different ports', () => {
    const roles = ['maker', 'critic', 'playtester', 'director', 'dreamer', 'talent', 'main'];
    const ports = new Set(roles.map((r) => worktreePort(`C:/gw/${r}`, {})));
    expect(ports.size).toBe(roles.length);
  });

  it('obeys STUDIO_PORT', () => {
    expect(worktreePort('C:/gw/maker', { STUDIO_PORT: '4321' })).toBe(4321);
  });

  it('refuses a STUDIO_PORT that is not a port with a free one after it', () => {
    for (const bad of ['abc', '0', '65535', '4321.5', '-1']) {
      expect(() => worktreePort('C:/gw/maker', { STUDIO_PORT: bad })).toThrow(/STUDIO_PORT/);
    }
    expect(worktreePort('C:/gw/maker', { STUDIO_PORT: '65534' })).toBe(65534);
  });
});

// vite preview answers a missing version.txt with index.html: that must not pass for a stamp.
describe('STAMP', () => {
  it('accepts a build stamp and nothing else', () => {
    expect(STAMP.test('c734ee2f1e7cb3acc5d0cb855c3f124aaf530776+dirty 410c6e63-2f8d-4d9f-97ae-856d164964e0')).toBe(true);
    expect(STAMP.test('<!doctype html>\n<html lang="en">')).toBe(false);
    expect(STAMP.test('')).toBe(false);
  });
});
