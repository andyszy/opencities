// Where the leafy trees stand in map view. They are the walking trees of explore/leaves.ts, and reach as far from a center.
// The viewer loads them only after the first view is up, and only for a map that has trees.

/** The center is on the line of sight, at most this far from the camera, so the nearest trees on the screen are the leafy ones. */
export const AHEAD = 110;
/** As far as leafy trees reach from their center, as in explore/leaves.ts. */
export const REACH = 200;
/** How bright leafy trees are, beyond 240 m of the camera, against the walking ones. Seen from above, the simple crowns past the ring are darker than lit sprays. */
export const FAR = 0.6;
/** How many milliseconds of a frame the leafy trees may take to sort and grow: as while walking, and more when a picture waits for them. */
export const BUDGET = { moving: 0.75, still: 12 };

type Point = { x: number; y: number; z: number };

/**
 * The center of the leafy trees for a camera at `eye` that looks at `target`, or null when the camera is too high for any to show.
 * On the ground below a point half the way to what it looks at, and at most `AHEAD` metres along the line of sight, so the most detailed ring
 * lies on the trees in the lower middle of the picture. A camera high above has none, so far views cost nothing.
 */
export function canopyAt(eye: Point, target: Point, out: Point, ground: (x: number, z: number) => number = () => target.y): Point | null {
  const dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z, length = Math.hypot(dx, dy, dz);
  const along = length ? Math.min(length / 2, AHEAD) / length : 0;
  out.x = eye.x + dx * along; out.z = eye.z + dz * along; out.y = ground(out.x, out.z);
  return eye.y - out.y < REACH ? out : null;
}

/** Whether map view should have leafy trees at all: a map with trees, after its first view, while nobody walks, drives, wears a headset or stands inside a building. */
export function canopyWanted(state: { trees: number; revealed: boolean; walking: boolean; riding: boolean; headset: boolean; inside: boolean }) {
  return state.trees > 0 && state.revealed && !state.walking && !state.riding && !state.headset && !state.inside;
}
