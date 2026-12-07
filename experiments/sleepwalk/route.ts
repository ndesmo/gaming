import type { Vec2 } from './logic.ts';

// The gap: x in (0, 12). A remembered bridge that doglegs once around where a pier stood.
// (The route ends 3 m past the far edge, so in check.ts a bot more than 3 m behind her stops on
// the gap when she stops: lags past 3 m fail for that reason, not for the boards.)
export const ROUTE: Vec2[] = [{ x: -3, z: 0 }, { x: 4, z: 0 }, { x: 6.5, z: 2.5 }, { x: 15, z: 2.5 }];
export const onGap = (q: Vec2) => q.x > 0 && q.x < 12;
