/** The sums behind the ways of looking at someone who roams, apart from three.js so they can be tested. Angles are like the rest of roaming: 0 is north, and they grow toward the west. */

/** Behind the person, or through their eyes. */
export const VIEWS = ["behind", "first"] as const;
export type View = (typeof VIEWS)[number];
export const nextView = (v: View): View => VIEWS[(VIEWS.indexOf(v) + 1) % VIEWS.length];

/** How far down they can look, and up with a number below 0. Through their own eyes they can look up at a tower. */
export const PITCH: Record<View, [least: number, most: number]> = { behind: [-0.5, 1.2], first: [-1.2, 1.2] };
export const tilted = (v: View, pitch: number) => Math.max(PITCH[v][0], Math.min(PITCH[v][1], pitch));

/** The way from what the camera looks at back to the camera, one meter long. Looking is the other way. */
export const backOf = (yaw: number, pitch: number): [x: number, y: number, z: number] => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];

/** How high someone's eyes are over their feet, or over the ground under what they ride, in meters. */
export const EYES = { standing: 1.68, sitting: 1.35, cycling: 1.55, /* On the duck's back, above its body. */ duck: 2.2 };
