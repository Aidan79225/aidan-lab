/**
 * @fileoverview One sitting at the pool: the state, whoever is passing
 * through, and everything the player can do. It knows nothing of screens,
 * sound or storage, so the web page and the Claude mod drive the same one.
 */

import * as clock from '../domain/clock.js';
import * as R from '../domain/residents.js';
import * as sim from '../domain/sim.js';
import {bestSpending} from './advice.js';

/** How long each visitor takes to cross the pool, in seconds. */
const VISIT_SECONDS = {
  turtle: 22,
  puffer: 16,
  hermit: 24,
  jelly: 18,
  seahorse: 12,
};

const FIRST_DRIFT_AFTER = 2;
const FIRST_VISIT_AFTER = 35;
const DRIFT_SECONDS = 8;
/**
 * Bubbles come in all waters, thicker in a shore's good time: how many
 * times longer the next is in coming, in the good time and out of it. Over
 * a whole tide the pool has as many as when they came at high water only,
 * one after another (1/3 / 2 + 2/3 / 4 = 1/3), and the reef as many as at
 * four times the wait through its good time only (0.45 / 6 + 0.55 / 15
 * against 0.45 / 4).
 */
const DRIFT_WAITS = {
  tide: {good: 2, other: 4},
  reef: {good: 6, other: 15},
};
const DRIFTS_AT_ONCE = 3;
/** The current only brings in a bubble nobody caught, as it fades. */
const DRIFT_FADING_AT = 0.95;
const CREATURES_BEFORE_VISITS = 5;
const MOST_BOUGHT_AT_ONCE = 500;
/** The most purchases one press of `follow` makes. */
export const MOST_FOLLOWED = 500;
const CHECK_EVERY = 0.2;
/**
 * A tap is worth its full share once in this many seconds: quicker taps
 * share it between them, so tapping faster brings no more.
 */
const TAP_REST = 1;

/**
 * Work done beside the pool stirs the water: each stir brings the next
 * bubble and the next visitor this many seconds nearer, never nearer than
 * the floor. A bubble still has to be caught and a visitor greeted.
 */
const STIR_SECONDS = 2;
/**
 * An absence shorter than this simply passes, as if the pool were watched;
 * in a longer one, or a moment moved by as much, a tide turns unseen.
 */
const SHORT_ABSENCE = 60;
const STIR_FLOOR = 1;
/**
 * How many stirs the water takes at once, and how long it rests for each
 * one after. Work that goes on so brings 20 seconds in 60: a visitor, due
 * every 50 to 100 seconds, then comes about a quarter sooner, much as one
 * level of the `guests` upgrade does; a burst of hundreds counts as ten,
 * 20 seconds more, once.
 */
const STIRS_AT_ONCE = 10;
const STIR_REST = 6;

/**
 * Something that happened while time passed, for whoever shows the game.
 * A resident's news names it by `uid`, and a molt says `from` and `to`.
 * @typedef {{type: string, id?: string, drift?: !Object<string, *>, amount?: number,
 *     achievement?: {kind: string, n: number}, uid?: string, n?: number,
 *     from?: string, to?: string, isAuto?: boolean, slots?: number}}
 *     SessionEvent
 */

/**
 * Whoever is passing through a pool, when the next are due, and how many
 * stirs the water still takes.
 * @typedef {{visitor: ?Object<string, *>, drifts: !Array<!Object>,
 *     driftIn: number, visitIn: number, stirsLeft: (number|undefined)}}
 *     Passers
 */

/**
 * What a stretch with nobody at the pool came to: what was gathered, over
 * how many minutes the rules paid for, of how many spent away, and how many
 * creatures the residents ate meanwhile.
 * @typedef {{gained: number, minutes: number, awayMinutes: number,
 *     ate: number}} TimeAway
 */

/**
 * What one press of `follow` did: how many creatures came, how many times
 * the shores were tended and the pool made bigger, and the kinds that are
 * new on this shore.
 * @typedef {{creatures: number, tendings: number, rooms: number,
 *     firsts: !Array<string>}} Followed
 */

/**
 * @param {number} wait Seconds until something is due.
 * @param {number} seconds How much sooner a stir would have it.
 * @return {number} The wait after the stir: never under the floor, unless
 *     it already was.
 */
function stirred(wait, seconds) {
  return Math.min(wait, Math.max(STIR_FLOOR, wait - seconds));
}

/** One sitting at the pool. */
export class Session {
  /**
   * @param {!Object<string, *>} state A pool as the rules keep it.
   * @param {function(): number=} random A source of chance, 0 to 1.
   */
  constructor(state, random = Math.random) {
    /** @type {!Object<string, *>} */
    this.state = state;
    /** @private @const */
    this.random_ = random;
    /** @type {!Array<{x: number, p: number}>} Glowing bubbles on their way. */
    this.drifts = [];
    /** @type {?Object<string, *>} Whoever is passing through. */
    this.visitor = null;
    /** @private */
    this.driftIn_ = FIRST_DRIFT_AFTER;
    /** @private */
    this.visitIn_ = FIRST_VISIT_AFTER;
    /** @private */
    this.stirsLeft_ = STIRS_AT_ONCE;
    /** @private */
    this.checkIn_ = 0;
    /** @private Seconds since the last tap, as far as TAP_REST. */
    this.tapRest_ = TAP_REST;
    /** @private What a resident's care brought, to tell with the next news. */
    this.pending_ = [];
    /** @private The residents known to be asleep, to tell of falling so once. */
    this.asleep_ = new Set();
    this.settle_();
    this.knowAsleep_();
  }

  /** Forgets what was passing and takes the pool as it now stands. @private */
  settle_() {
    this.drifts.length = 0;
    this.visitor = null;
    this.wasBloom_ = this.state.bloom >= 1;
    this.wasPeak_ = sim.isHighTide(this.state);
    this.pending_ = [];
    this.asleep_.clear();
  }

  /**
   * Lets time pass for the residents: what they did, and which of them has
   * just fallen asleep for want of anything to eat.
   * @private
   */
  advanceResidents_(dt, events) {
    const state = this.state;
    const slots = R.slots(state);
    events.push(...this.pending_.splice(0), ...R.tickResidents(state, dt));
    this.noteSlots_(slots, events);
    for (const resident of this.residents()) {
      const isAsleep = R.isAsleep(state, resident);
      if (isAsleep && !this.asleep_.has(resident.uid)) {
        events.push({type: 'residentAsleep', uid: resident.uid});
      }
      this.asleep_[isAsleep ? 'add' : 'delete'](resident.uid);
    }
  }

  /** Tells of a place opened since there were `before`. @private */
  noteSlots_(before, events) {
    const slots = R.slots(this.state);
    if (slots > before) {
      events.push({type: 'slotOpened', slots});
    }
  }

  /** Tells, with the next news, of a resident made ready by a hand. @private */
  noteReady_(resident, wasReady) {
    if (resident && !wasReady && R.isReady(resident)) {
      this.pending_.push({type: 'residentReady', uid: resident.uid});
    }
  }

  /**
   * @param {string} uid
   * @return {?Object<string, *>} The resident of that uid; null where there
   *     is none.
   */
  resident(uid) {
    return this.residents().find(resident => resident.uid === uid) || null;
  }

  /** @return {!Array<!Object<string, *>>} Every resident, as the save has them. */
  residents() {
    return (this.state.res && this.state.res.list) || [];
  }

  /**
   * Lets time pass.
   * @param {number} dt Seconds.
   * @param {{encounters: (boolean|undefined)}=} options Without encounters
   *     nobody new comes by and a save's notes wait: for a title screen.
   * @return {!Array<!SessionEvent>}
   */
  advance(dt, {encounters = true} = {}) {
    const events = [];
    sim.tick(this.state, dt);
    this.advanceResidents_(dt, events);
    this.tapRest_ = Math.min(TAP_REST, this.tapRest_ + dt);
    const rested = this.stirsLeft_ + dt / STIR_REST;
    this.stirsLeft_ = Math.min(STIRS_AT_ONCE, rested);
    this.advanceDrifts_(dt, events);
    if (encounters) {
      this.advanceVisitor_(dt, events);
      this.tellNotes_(events);
    }
    const isBloom = this.state.bloom >= 1;
    if (isBloom && !this.wasBloom_) {
      events.push({type: 'bloom'});
    }
    this.wasBloom_ = isBloom;
    const isPeak = sim.isHighTide(this.state);
    if (isPeak && !this.wasPeak_) {
      events.push({type: 'peak'});
    }
    this.wasPeak_ = isPeak;
    this.checkIn_ -= dt;
    if (this.checkIn_ <= 0) {
      this.checkIn_ = CHECK_EVERY;
      this.check_(events);
    }
    return events;
  }

  /** @private */
  advanceDrifts_(dt, events) {
    const state = this.state;
    this.driftIn_ -= dt;
    if (this.driftIn_ <= 0 && this.drifts.length < DRIFTS_AT_ONCE) {
      const drift = {
        x: 0.1 + this.random_() * 0.8,
        p: 0,
        span: DRIFT_SECONDS,
      };
      this.drifts.push(drift);
      const waits = DRIFT_WAITS[sim.habOf(state)];
      const wait = sim.isHighTide(state) ? waits.good : waits.other;
      this.driftIn_ = (3.5 + this.random_() * 3) * wait;
      events.push({type: 'driftSpawned', drift});
    }
    for (const drift of this.drifts) {
      drift.p += dt / DRIFT_SECONDS;
    }
    if (sim.upLevel(state, 'auto')) {
      const fading = this.drifts.filter(drift => drift.p > DRIFT_FADING_AT);
      for (const drift of fading) {
        events.push({
          type: 'driftCollected',
          drift,
          amount: this.collectDrift(drift, sim.AUTO_SHARE),
        });
      }
    }
    this.drifts = this.drifts.filter(drift => drift.p < 1);
  }

  /** @private */
  advanceVisitor_(dt, events) {
    const visitor = this.visitor;
    if (!visitor) {
      this.visitIn_ -= dt;
      const isLively = sim.total(this.state) >= CREATURES_BEFORE_VISITS;
      if (this.visitIn_ <= 0 && isLively) {
        events.push({type: 'visitorArrived', id: this.callVisitor().id});
      }
      return;
    }
    visitor.a += dt / visitor.span;
    if (visitor.caught) {
      visitor.out += dt * 1.5;
    }
    if (visitor.a >= 1 || visitor.out >= 1) {
      this.visitor = null;
      const sooner = 1 - 0.2 * sim.upLevel(this.state, 'guests');
      this.visitIn_ = (50 + this.random_() * 50) * sooner;
      events.push({type: 'visitorLeft', id: visitor.id});
    }
  }

  /** Deeds done and shores reached since the last look. @private */
  check_(events) {
    for (const achievement of sim.checkAchievements(this.state)) {
      events.push({type: 'achievement', achievement});
    }
    for (const id of sim.openHabitats(this.state)) {
      events.push({type: 'habitatOpened', id});
    }
    for (const uid of R.layEggs(this.state)) {
      events.push({type: 'eggLaid', uid});
    }
  }

  /**
   * Tells, once, what a save had to say of itself as it was read back
   * (save.js): each note is named by its text. @private
   */
  tellNotes_(events) {
    for (const id of this.state.notes || []) {
      events.push({type: 'note', id});
    }
    delete this.state.notes;
  }

  /**
   * Puts the pool at the moment it is on the wall's clock. Whoever runs
   * the pool reads that clock and calls this after letting time pass, so
   * that the pool's day and tide are the player's own. A moment nobody
   * watched pass tells of no tide that turned in it.
   * @param {number} ms Milliseconds since 1970.
   * @param {number} zone How many minutes east of UTC the player's clock
   *     stands.
   */
  keepTime(ms, zone) {
    const state = this.state;
    const moved = Math.abs(ms - state.wall) / 1000;
    sim.setMoment(state, ms, zone);
    if (moved >= SHORT_ABSENCE) {
      this.wasPeak_ = sim.isHighTide(state);
    }
  }

  /**
   * @return {boolean} Whether the pool looks dark, by the player's own
   *     clock: the only time its night visitors come.
   */
  isNight() {
    const state = this.state;
    return clock.isNight(clock.dayS(state.wall, state.zone));
  }

  /**
   * Brings a visitor in: the one named, or one drawn by lot.
   * @param {string=} id
   * @return {!Object<string, *>} The visitor.
   */
  callVisitor(id) {
    if (!id) {
      const dark = this.isNight();
      const pool = sim.VISITORS.filter(v => !v.night || dark);
      let lot = this.random_() * pool.reduce((sum, v) => sum + v.weight, 0);
      id = (pool.find(v => (lot -= v.weight) < 0) || pool[0]).id;
    }
    this.visitor = {
      id,
      a: 0,
      span: VISIT_SECONDS[id],
      dir: this.random_() < 0.5 ? -1 : 1,
      x: this.random_(),
      y: this.random_(),
      caught: false,
      out: 0,
    };
    return this.visitor;
  }

  /** @return {boolean} Whether somebody is there to be greeted. */
  canGreet() {
    return !!this.visitor && !this.visitor.caught;
  }

  /**
   * Greets the visitor.
   * @return {?Object<string, *>} What it left behind, or null with nobody to greet.
   */
  greet() {
    if (!this.canGreet()) {
      return null;
    }
    const result = sim.visit(this.state, this.visitor.id);
    this.visitor.caught = true;
    if (result.bloom) {
      // the visitor's own news covers it
      this.wasBloom_ = this.state.bloom >= 1;
    }
    return result;
  }

  /**
   * Catches a glowing bubble.
   * @param {!Object<string, *>} drift One of `drifts`.
   * @param {number=} share What part of its worth is had; all of it unless
   *     said.
   * @return {number} What it was worth.
   */
  collectDrift(drift, share) {
    const at = this.drifts.indexOf(drift);
    if (at < 0) {
      return 0;
    }
    this.drifts.splice(at, 1);
    // only a bubble caught by hand counts for the residents, not the current's
    if (share === undefined) {
      R.markBubble(this.state);
    }
    return sim.collect(this.state, share);
  }

  /**
   * Taps the water. Taps closer together than a second share one full tap.
   * @return {number} What the tap was worth.
   */
  tap() {
    const share = this.tapRest_ / TAP_REST;
    this.tapRest_ = 0;
    return sim.tap(this.state, share);
  }

  /**
   * Stirs the water, so the next bubble and the next visitor come sooner.
   * Only whole stirs count, and only as many as the water still takes: it
   * takes a few at once and one more for every few seconds of rest.
   * @param {number} amount How many stirs.
   * @return {number} How many counted.
   */
  stir(amount) {
    const counted = Math.floor(Math.min(amount, this.stirsLeft_));
    if (!(counted > 0)) {
      return 0;
    }
    this.stirsLeft_ -= counted;
    R.stirWater(this.state);
    const seconds = counted * STIR_SECONDS;
    this.driftIn_ = stirred(this.driftIn_, seconds);
    if (!this.visitor) {
      // with somebody here, the next is only counted from their leaving
      this.visitIn_ = stirred(this.visitIn_, seconds);
    }
    return counted;
  }

  /**
   * What buying in the given mode would get right now. Buying several at
   * once stops before one that would leave the pool making less than it did
   * with one fewer: a press of x10 or max never undoes itself.
   * @param {string} id A species.
   * @param {number} mode How many are wanted at once; Infinity for all.
   * @return {{count: number, sum: number}} How many, and for how much; with
   *     none affordable, the price of one.
   */
  quote(id, mode) {
    const state = this.state;
    const room = sim.cap(state) - sim.total(state);
    const limit = Math.min(mode, room, MOST_BOUGHT_AT_ONCE);
    const counts = {...state.counts};
    let made = sim.rates(state).total;
    let count = 0;
    let sum = 0;
    while (count < limit && sum + sim.price(state, id, count) <= state.n) {
      counts[id]++;
      const after = sim.rates({...state, counts}).total;
      if (count > 0 && after <= made) {
        break;
      }
      made = after;
      sum += sim.price(state, id, count);
      count++;
    }
    return {count, sum: count ? sum : sim.price(state, id)};
  }

  /**
   * Buys as many as the mode allows.
   * @param {string} id A species.
   * @param {number} mode
   * @return {{count: number, firstEver: boolean, milestone: ?number}}
   *     How many came, whether the kind is new here, and the milestone the
   *     purchase reached, if it reached one.
   */
  buy(id, mode) {
    const state = this.state;
    const {count} = this.quote(id, mode);
    if (!sim.unlocked(state, id) || !count) {
      return {count: 0, firstEver: false, milestone: null};
    }
    const owned = state.counts[id];
    const before = sim.milestoneMult(owned);
    for (let i = 0; i < count; i++) {
      sim.buy(state, id);
    }
    const now = state.counts[id];
    const reached = sim.milestoneMult(now) > before;
    return {
      count,
      firstEver: owned === 0,
      milestone: reached ? sim.MILESTONES.filter(m => m <= now).pop() : null,
    };
  }

  /**
   * What tending in the given mode would get right now: each tending costs
   * more than the last.
   * @param {number} mode How many are wanted at once; Infinity for all.
   * @return {{count: number, sum: number}} How many, and for how much; with
   *     none affordable, the price of one.
   */
  quoteTend(mode) {
    const state = this.state;
    const limit = Math.min(mode, MOST_BOUGHT_AT_ONCE);
    const trial = {...state, peak: {...state.peak}};
    let count = 0;
    while (count < limit && sim.tend(trial)) {
      count++;
    }
    return {count, sum: count ? state.n - trial.n : sim.careCost(state)};
  }

  /**
   * Tends the shores, as many times as the mode allows and the pool can pay.
   * @param {number} mode
   * @return {number} How many times it was tended.
   */
  tend(mode) {
    const {count} = this.quoteTend(mode);
    for (let i = 0; i < count; i++) {
      sim.tend(this.state);
    }
    R.markTends(this.state, count);
    return count;
  }

  /** @return {boolean} Whether the pool grew. */
  expand() {
    return sim.expand(this.state);
  }

  /**
   * @return {boolean} Whether the nutrients in hand pay for something the
   *     next step would name: whether `follow` would do anything.
   */
  canFollow() {
    return !!bestSpending(this.state, sim.rates(this.state));
  }

  /**
   * Spends the nutrients in hand as the next step advises, one purchase
   * after another until it advises none they pay for: room for a full pool,
   * the creature that pays for itself soonest, a tending. It stays on this
   * shore, rides no spring tide and spends no pearl: those are the
   * player's to choose. So a pool looked at once an hour is kept as well as
   * its nutrients allow, however few the presses.
   * @return {!Followed} What was done; nothing, with nothing advised.
   */
  follow() {
    const state = this.state;
    const done = {creatures: 0, tendings: 0, rooms: 0, firsts: []};
    for (let step = 0; step < MOST_FOLLOWED; step++) {
      const purchase = bestSpending(state, sim.rates(state));
      if (!purchase) {
        break;
      }
      if (purchase.isRoom) {
        done.rooms += this.expand() ? 1 : 0;
      } else if (purchase.isCare) {
        done.tendings += this.tend(1);
      } else {
        const {count, firstEver} = this.buy(purchase.id, 1);
        done.creatures += count;
        if (count && firstEver) {
          done.firsts.push(purchase.id);
        }
      }
      // what is advised can be paid for; were it ever not, the press ends
      if (done.creatures + done.tendings + done.rooms <= step) {
        break;
      }
    }
    return done;
  }

  /** @return {number} Pearls gained; 0 when no spring tide was ready. */
  springTide() {
    const gain = sim.springTide(this.state);
    if (gain > 0) {
      // the residents stay, and have lived through it
      R.markSpring(this.state);
      this.settle_();
    }
    return gain;
  }

  /**
   * Goes to another shore.
   * @param {string} habitat
   * @param {number} now Milliseconds.
   * @return {number} 0, a shore set aside having gathered into the shared
   *     nutrients all along; -1 when it is closed or is where the player
   *     already is.
   */
  goTo(habitat, now) {
    const gained = sim.switchTo(this.state, habitat, now);
    if (gained >= 0) {
      this.settle_();
    }
    return gained;
  }

  /**
   * Pays for time spent away.
   * @param {number} seconds
   * @return {!TimeAway} What was gathered, over how many paid minutes of
   *     how many away; nothing for a short absence, which simply passes.
   *     Either way the pool's moment ends that many seconds on.
   */
  welcomeBack(seconds) {
    const state = this.state;
    const until = state.wall + Math.max(0, seconds) * 1000;
    // still water is rested water
    this.stirsLeft_ = Math.min(
      STIRS_AT_ONCE,
      this.stirsLeft_ + Math.max(0, seconds) / STIR_REST,
    );
    // the pool is paid for what it held before the residents ate from it
    const gained = sim.offline(state, seconds);
    const paid = sim.OFFLINE_CAP * (1 + sim.upLevel(state, 'offline'));
    const isLong = seconds >= SHORT_ABSENCE;
    const {ate, ready} = isLong
      ? R.residentsAway(state, seconds, Math.min(seconds, paid))
      : {ate: 0, ready: []};
    // one made ready meanwhile is told with the next news, unless it molts by itself
    if (!(state.res && state.res.auto)) {
      for (const uid of ready) {
        this.pending_.push({type: 'residentReady', uid});
      }
    }
    if (gained <= 0) {
      const short = Math.max(0, Math.min(seconds, SHORT_ABSENCE));
      sim.tick(state, short);
      if (!isLong) {
        this.pending_.push(...R.tickResidents(state, short));
      }
    }
    // the tides of the absence are counted, and nothing else of them: no
    // high water was paid for, and one that came in unseen is not told of
    sim.setMoment(state, until, state.zone);
    if (isLong) {
      this.wasPeak_ = sim.isHighTide(state);
    }
    if (gained <= 0) {
      return {gained: 0, minutes: 0, awayMinutes: 0, ate};
    }
    return {
      gained,
      minutes: Math.floor(Math.min(seconds, paid) / 60),
      awayMinutes: Math.floor(seconds / 60),
      ate,
    };
  }

  /**
   * Hands over the day's shells, once a day.
   * @param {!Date} date The player's own clock.
   * @return {?{streak: number, shells: number}}
   */
  claimDaily(date) {
    const local = date.getTime() - date.getTimezoneOffset() * 60000;
    return sim.claimDaily(this.state, Math.floor(local / 864e5));
  }

  /**
   * Takes up another pool: a loaded save, or a new beginning.
   * @param {!Object<string, *>} state
   */
  adopt(state) {
    this.state = state;
    this.settle_();
    this.knowAsleep_();
  }

  /**
   * Takes those already asleep in a pool taken up as known, so that what
   * was told of it before is not told again. @private
   */
  knowAsleep_() {
    for (const resident of this.residents()) {
      if (R.isAsleep(this.state, resident)) {
        this.asleep_.add(resident.uid);
      }
    }
  }

  /**
   * Takes the pool as another sitting at it left it, with whoever was
   * passing there. A sitting that did not say who was keeps its own, unless
   * the water is not the same water any more.
   * @param {!Object<string, *>} state
   * @param {?Passers=} passers
   */
  share(state, passers) {
    const isSameWater =
      sim.habOf(state) === sim.habOf(this.state) &&
      (state.springs || 0) === (this.state.springs || 0);
    this.state = state;
    // what this sitting's own care brought was of the pool it no longer holds
    this.pending_ = [];
    if (!isSameWater) {
      this.settle_();
      this.knowAsleep_();
    }
    if (passers) {
      this.bringBack(passers);
    }
  }

  /**
   * @return {!Passers} Whoever is passing as they are now, and when the next
   *     are due, for another sitting at the pool to see the same.
   */
  passers() {
    return {
      visitor: this.visitor && {...this.visitor},
      drifts: this.drifts.map(drift => ({...drift})),
      driftIn: this.driftIn_,
      visitIn: this.visitIn_,
      stirsLeft: this.stirsLeft_,
    };
  }

  /**
   * Has pass whoever `passers` says, in place of whoever was.
   * @param {!Passers} passers
   */
  bringBack(passers) {
    const drifts = Array.isArray(passers.drifts) ? passers.drifts : [];
    this.visitor = passers.visitor ? {...passers.visitor} : null;
    this.drifts = drifts.map(drift => ({...drift}));
    if (Number.isFinite(passers.driftIn)) {
      this.driftIn_ = passers.driftIn;
    }
    if (Number.isFinite(passers.visitIn)) {
      this.visitIn_ = passers.visitIn;
    }
    if (Number.isFinite(passers.stirsLeft)) {
      const left = Math.max(0, passers.stirsLeft);
      this.stirsLeft_ = Math.min(STIRS_AT_ONCE, left);
    }
  }

  /**
   * Pets a resident: warmth for an egg, care for the rest. A hand that was
   * just there has to rest a moment first.
   * @param {string} uid
   * @return {boolean} Whether it counted.
   */
  petResident(uid) {
    const resident = this.resident(uid);
    const wasReady = !!resident && R.isReady(resident);
    const isDone = R.pet(this.state, uid);
    this.noteReady_(resident, wasReady);
    return isDone;
  }

  /**
   * Feeds a resident one creature of its kind by hand.
   * @param {string} uid
   * @return {?string} The species it ate; null when it could not.
   */
  feedResident(uid) {
    const resident = this.resident(uid);
    const wasReady = !!resident && R.isReady(resident);
    const id = R.feedOne(this.state, uid);
    this.noteReady_(resident, wasReady);
    return id;
  }

  /**
   * Molts a resident, or hatches an egg, if it is still the form `from` and
   * ready: done over on another sitting's pool, it is done once.
   * @param {string} uid
   * @param {string} from
   * @return {?{uid: string, from: string, to: string}}
   */
  moltResident(uid, from) {
    const slots = R.slots(this.state);
    const molted = R.molt(this.state, uid, from);
    this.noteSlots_(slots, this.pending_);
    return molted;
  }

  /**
   * @param {string} uid
   * @param {string} diet One of `R.DIETS`.
   * @return {boolean} Whether it was set.
   */
  setResidentDiet(uid, diet) {
    return R.setDiet(this.state, uid, diet);
  }

  /**
   * @param {string} uid
   * @param {string} portion One of `R.PORTIONS`.
   * @return {boolean} Whether it was set.
   */
  setResidentPortion(uid, portion) {
    return R.setPortion(this.state, uid, portion);
  }

  /** @param {boolean} on Whether a ready resident molts by itself. */
  setAutoMolt(on) {
    R.setAutoMolt(this.state, on);
  }

  /**
   * @param {string} uid
   * @param {number|string} name A default name's number, or the player's own.
   * @return {boolean} Whether it was named.
   */
  renameResident(uid, name) {
    return R.rename(this.state, uid, name);
  }

  /**
   * Returns a full-grown resident to the sea, if it is still the form seen.
   * @param {string} uid
   * @param {string} form
   * @return {boolean} Whether it went.
   */
  releaseResident(uid, form) {
    return R.release(this.state, uid, form);
  }

  /**
   * Starts over from nothing.
   * @param {number} now Milliseconds.
   */
  reset(now) {
    this.adopt(sim.newState(now));
  }
}
