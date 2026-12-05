/**
 * @fileoverview The pool as one SVG picture, painted by the same painter the
 * web page uses, for a surface that shows markup and not a canvas.
 */

import * as sim from '../../domain/sim.js';
import {ICON, buildScene, put} from '../../presenter/art.js';
import {SHOWN, paintPool} from '../../presenter/pool_painter.js';
import {ROOT_ATTRIBUTES, SvgContext} from './svg_context.js';

/** The effects of the moment, none of which a still picture shows. */
const NOTHING_PASSING = {
  held: null,
  tap: {x: 0, y: 0, t: -9},
  washT: -1,
  reveal: null,
  nextHeart: Infinity,
};

/** Below this a creature looks worried, so it is a drawing of its own. */
const CONTENT_FROM = 0.6;

/** How many different rhythms the crowd bobs to. */
const RHYTHMS = 4;

const MOTION = `<style>
.b0,.b1,.b2,.b3{animation:bob 5s ease-in-out infinite alternate}
.b1{animation-duration:6.5s;animation-delay:-2s}
.b2{animation-duration:8s;animation-delay:-5s}
.b3{animation-duration:4.2s;animation-delay:-1s}
@keyframes bob{from{transform:translateY(-2px)}to{transform:translateY(3px)}}
@media (prefers-reduced-motion: reduce){.b0,.b1,.b2,.b3{animation:none}}
</style>`;

/**
 * Stands in for the painter's `put`: every creature of a kind is a stamp of
 * one drawing, which keeps a crowded pool a small picture.
 * @param {number} time The moment the one drawing shows.
 * @return {function(...*)}
 */
function makeStamp(time) {
  let stamped = 0;
  return (c, id, x, y, scale, dir, tm, seed, mood, shadow, stretch = 1) => {
    const isContent = mood === undefined || mood >= CONTENT_FROM;
    const key = id + (isContent ? '' : '-sad');
    c.define(key, layer => {
      put(layer, id, 0, 0, 1, 1, time, ICON, isContent ? 1 : 0.3, shadow);
    });
    c.save();
    c.translate(x, y);
    c.scale(scale * dir * stretch, scale / stretch);
    c.use(key, 'b' + (stamped++ % RHYTHMS));
    c.restore();
  };
}

/**
 * Paints the pool once, at one level of detail.
 * @param {!Session} session
 * @param {!Object} options As `poolPicture` takes them.
 * @param {{density: number, growth: number}} detail How much of the crowd to
 *     draw (1 for all the web page would), and how overgrown the scene is.
 * @return {string} An SVG document.
 */
function paintPicture(session, {width, height, time, fill}, detail) {
  const state = session.state;
  const context = new SvgContext();
  const layer = () => {
    const made = context.layer();
    return [made, made];
  };
  const growth = Math.min(state.level, detail.growth);
  const habitat = sim.habOf(state);
  const scene = buildScene(width, height, 1, growth, habitat, layer);
  // the painter rebuilds a scene that is not the pool's own; this one is
  scene.level = state.level;
  scene.hab = state.hab;
  const view = {
    ...NOTHING_PASSING,
    W: width,
    H: height,
    scene,
    st: state,
    session,
    tideLevel: habitat === 'reef' ? 0.5 : sim.isHighTide(state) ? 1 : 0,
    things: [],
    seen: {...state.counts},
    born: {},
    hearts: [],
    sparks: [],
    ripples: [],
    floats: [],
    moved: {},
    density: detail.density,
    put: makeStamp(time),
  };
  paintPool(context, view, time, sim.rates(state));
  // the body first: writing it is what settles which shapes are shared
  const body = context.body();
  const frame = fill
    ? 'preserveAspectRatio="xMidYMax slice"'
    : `width="${width}" height="${height}"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"` +
    ` ${frame} ${ROOT_ATTRIBUTES}>` +
    `${MOTION}<defs>${context.defs()}</defs>${body}</svg>`
  );
}

/** From the whole picture down to a sketch of it. */
const DETAILS = [
  {density: 1, growth: Infinity},
  {density: 0.6, growth: 8},
  {density: 0.35, growth: 2},
  {density: 0.2, growth: 0},
  {density: 0.08, growth: 0},
];

/**
 * @param {!Session} session
 * @param {{width: number, height: number, time: number, limit: number,
 *     fill: (boolean|undefined)}} options The picture's size, the moment it
 *     shows, the most characters it may run to, and whether it should fill
 *     whatever frame it is put in.
 * @return {string} An SVG document: the fullest picture within the limit,
 *     or the barest one where none is.
 */
export function poolPicture(session, options) {
  let picture = '';
  for (const detail of DETAILS) {
    picture = paintPicture(session, options, detail);
    if (picture.length <= options.limit) {
      break;
    }
  }
  return picture;
}

/**
 * @param {!Session} session
 * @return {string} Changes exactly when the picture would: a still picture
 *     is only painted again for a pool that looks different.
 */
export function pictureKey(session) {
  const state = session.state;
  const rates = sim.rates(state);
  const crowd = sim
    .speciesOf(state)
    .map(species => {
      const fed = rates.per[species.id].fed;
      const shown = Math.min(state.counts[species.id], SHOWN[species.id]);
      return shown + (fed >= CONTENT_FROM ? '' : '-');
    })
    .join(',');
  const decor = (state.decor || [])
    .map(piece => piece.id + piece.x + piece.y)
    .join(',');
  return [
    sim.habOf(state),
    state.level,
    crowd,
    decor,
    sim.isHighTide(state),
    state.pearls > 0,
    session.visitor ? session.visitor.id + session.visitor.caught : '',
    session.drifts.length,
    state.bloom >= 1,
    session.isNight(),
  ].join('|');
}
