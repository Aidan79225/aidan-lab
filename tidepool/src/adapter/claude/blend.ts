/**
 * @fileoverview The backdrop's shader: it eases each still picture of the
 * pool into the next. The backdrop is painted ten times a second, so on its
 * own a creature jumps from place to place; here what is shown moves a
 * little of the way to the newest picture at every frame the GPU draws, and
 * a creature slides instead. It runs on the GPU alone, never on the thread
 * the app answers typing on. Where it does not play (the phone, Reduce
 * Motion, a shader that is too slow) the pictures show as they are.
 */

import {
  buffer,
  dt,
  exp,
  first,
  fresh,
  mix,
  picture,
  scene,
  shader,
  vec4,
} from 'claude-code/shader';
import type {Buffer} from 'claude-code/shader';

/**
 * How long, in seconds, what is shown takes to go about two thirds of the way
 * to a new picture. Well short of the tenth of a second between pictures, so
 * a creature is nearly where it is drawn before it moves on, and leaves only
 * a faint trace behind.
 */
const SETTLE = 0.045;

/** What is shown: last frame's, moved on toward the newest picture. */
const shown: Buffer = buffer({}, p => {
  const newest = scene.sample(p.uv);
  // nothing to ease from yet, or a window of another size
  if (first || fresh) {
    return newest;
  }
  return vec4(mix(shown.sample(p.uv), newest, 1 - exp(-dt / SETTLE)));
});

export default shader({
  fps: 60,
  passes: [shown, picture(p => shown.sample(p.uv))],
});
