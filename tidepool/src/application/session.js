import * as clock from '../domain/clock.js';
import * as R from '../domain/residents.js';
import * as sim from '../domain/sim.js';
import {bestSpending} from './advice.js';

const VISIT_SECONDS = {
  turtle: 22,
  puffer: 16,
  hermit: 24,
  jelly: 18,
  seahorse: 12,
};

const FIRST_DRIFT_AFTER = 2;
const FIRST_VISIT_AFTER = 35;
const DRIFT_CROSSING_SECONDS = 8;
const DRIFT_WAITS = {
  tide: {inGoodTime: 2, outOfIt: 4},
  reef: {inGoodTime: 6, outOfIt: 15},
};
const DRIFT_LOT_SECONDS = {least: 3.5, spread: 3};
const DRIFT_ACROSS = {least: 0.1, spread: 0.8};
const DRIFTS_AT_ONCE = 3;
const DRIFT_FADING_AT = 0.95;
const CREATURES_BEFORE_VISITS = 5;
const VISIT_LOT_SECONDS = {least: 50, spread: 50};
const SOONER_PER_GUESTS_LEVEL = 0.2;
const LEAVING_PER_SECOND = 1.5;
const MOST_BOUGHT_AT_ONCE = 500;
export const MOST_FOLLOWED = 500;
const CHECK_EVERY_SECONDS = 0.2;
const FULL_TAP_EVERY_SECONDS = 1;

const SECONDS_A_STIR_BRINGS = 2;
const SHORT_ABSENCE_SECONDS = 60;
const STIR_FLOOR_SECONDS = 1;
const STIRS_AT_ONCE = 10;
const SECONDS_TO_REST_A_STIR = 6;

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60000;
const MS_PER_DAY = 864e5;
const SECONDS_PER_MINUTE = 60;

function stirred(wait, seconds) {
  return Math.min(wait, Math.max(STIR_FLOOR_SECONDS, wait - seconds));
}

function drawn(lot, chance) {
  return lot.least + chance * lot.spread;
}

export class Session {
  constructor(state, random = Math.random) {
    this.state = state;
    this.random_ = random;
    this.drifts = [];
    this.visitor = null;
    this.driftIn_ = FIRST_DRIFT_AFTER;
    this.visitIn_ = FIRST_VISIT_AFTER;
    this.stirsLeft_ = STIRS_AT_ONCE;
    this.checkIn_ = 0;
    this.tapRest_ = FULL_TAP_EVERY_SECONDS;
    this.newsToTell_ = [];
    this.knownAsleep_ = new Set();
    this.forgetPassers_();
    this.knowAsleep_();
  }

  forgetPassers_() {
    this.drifts.length = 0;
    this.visitor = null;
    this.wasBloom_ = this.state.bloom >= 1;
    this.wasPeak_ = sim.isHighTide(this.state);
    this.newsToTell_ = [];
    this.knownAsleep_.clear();
  }

  advanceResidents_(dt, events) {
    const state = this.state;
    const slots = R.slots(state);
    events.push(...this.newsToTell_.splice(0), ...R.tickResidents(state, dt));
    this.noteSlots_(slots, events);
    for (const resident of this.residents()) {
      const isAsleep = R.isAsleep(state, resident);
      if (isAsleep && !this.knownAsleep_.has(resident.uid)) {
        events.push({type: 'residentAsleep', uid: resident.uid});
      }
      this.knownAsleep_[isAsleep ? 'add' : 'delete'](resident.uid);
    }
  }

  noteSlots_(before, events) {
    const slots = R.slots(this.state);
    if (slots > before) {
      events.push({type: 'slotOpened', slots});
    }
  }

  noteReady_(resident, wasReady) {
    if (resident && !wasReady && R.isReady(resident)) {
      this.newsToTell_.push({type: 'residentReady', uid: resident.uid});
    }
  }

  resident(uid) {
    return this.residents().find(resident => resident.uid === uid) || null;
  }

  residents() {
    return R.residentsListOf(this.state);
  }

  advance(dt, {encounters = true} = {}) {
    const events = [];
    sim.tick(this.state, dt);
    this.advanceResidents_(dt, events);
    this.tapRest_ = Math.min(FULL_TAP_EVERY_SECONDS, this.tapRest_ + dt);
    this.restStirs_(dt);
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
      this.checkIn_ = CHECK_EVERY_SECONDS;
      this.check_(events);
    }
    return events;
  }

  restStirs_(seconds) {
    const rested = this.stirsLeft_ + seconds / SECONDS_TO_REST_A_STIR;
    this.stirsLeft_ = Math.min(STIRS_AT_ONCE, rested);
  }

  advanceDrifts_(dt, events) {
    const state = this.state;
    this.driftIn_ -= dt;
    if (this.driftIn_ <= 0 && this.drifts.length < DRIFTS_AT_ONCE) {
      const drift = {
        x: drawn(DRIFT_ACROSS, this.random_()),
        p: 0,
        span: DRIFT_CROSSING_SECONDS,
      };
      this.drifts.push(drift);
      const waits = DRIFT_WAITS[sim.habOf(state)];
      const wait = sim.isHighTide(state) ? waits.inGoodTime : waits.outOfIt;
      this.driftIn_ = drawn(DRIFT_LOT_SECONDS, this.random_()) * wait;
      events.push({type: 'driftSpawned', drift});
    }
    for (const drift of this.drifts) {
      drift.p += dt / DRIFT_CROSSING_SECONDS;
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
      visitor.out += dt * LEAVING_PER_SECOND;
    }
    if (visitor.a >= 1 || visitor.out >= 1) {
      this.visitor = null;
      const guests = sim.upLevel(this.state, 'guests');
      const sooner = 1 - SOONER_PER_GUESTS_LEVEL * guests;
      this.visitIn_ = drawn(VISIT_LOT_SECONDS, this.random_()) * sooner;
      events.push({type: 'visitorLeft', id: visitor.id});
    }
  }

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

  tellNotes_(events) {
    for (const id of this.state.notes || []) {
      events.push({type: 'note', id});
    }
    delete this.state.notes;
  }

  keepTime(ms, zone) {
    const state = this.state;
    const moved = Math.abs(ms - state.wall) / MS_PER_SECOND;
    sim.setMoment(state, ms, zone);
    if (moved >= SHORT_ABSENCE_SECONDS) {
      this.wasPeak_ = sim.isHighTide(state);
    }
  }

  isNight() {
    const state = this.state;
    return clock.isNight(clock.secondsIntoDay(state.wall, state.zone));
  }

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

  canGreet() {
    return !!this.visitor && !this.visitor.caught;
  }

  greet() {
    if (!this.canGreet()) {
      return null;
    }
    const result = sim.visit(this.state, this.visitor.id);
    this.visitor.caught = true;
    if (result.bloom) {
      this.wasBloom_ = this.state.bloom >= 1;
    }
    return result;
  }

  collectDrift(drift, share) {
    const at = this.drifts.indexOf(drift);
    if (at < 0) {
      return 0;
    }
    this.drifts.splice(at, 1);
    const isByHand = share === undefined;
    if (isByHand) {
      R.markBubble(this.state);
    }
    return sim.collect(this.state, share);
  }

  tap() {
    const share = this.tapRest_ / FULL_TAP_EVERY_SECONDS;
    this.tapRest_ = 0;
    return sim.tap(this.state, share);
  }

  stir(amount) {
    const counted = Math.floor(Math.min(amount, this.stirsLeft_));
    if (!(counted > 0)) {
      return 0;
    }
    this.stirsLeft_ -= counted;
    R.stirWater(this.state);
    const seconds = counted * SECONDS_A_STIR_BRINGS;
    this.driftIn_ = stirred(this.driftIn_, seconds);
    if (!this.visitor) {
      this.visitIn_ = stirred(this.visitIn_, seconds);
    }
    return counted;
  }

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

  tend(mode) {
    const {count} = this.quoteTend(mode);
    for (let i = 0; i < count; i++) {
      sim.tend(this.state);
    }
    R.markTends(this.state, count);
    return count;
  }

  expand() {
    return sim.expand(this.state);
  }

  canFollow() {
    return !!bestSpending(this.state, sim.rates(this.state));
  }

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
      const didNothing = done.creatures + done.tendings + done.rooms <= step;
      if (didNothing) {
        break;
      }
    }
    return done;
  }

  springTide() {
    const gain = sim.springTide(this.state);
    if (gain > 0) {
      R.markSpring(this.state);
      this.forgetPassers_();
    }
    return gain;
  }

  goTo(habitat, now) {
    const gained = sim.switchTo(this.state, habitat, now);
    if (gained >= 0) {
      this.forgetPassers_();
    }
    return gained;
  }

  welcomeBack(seconds) {
    const state = this.state;
    const until = state.wall + Math.max(0, seconds) * MS_PER_SECOND;
    this.restStirs_(Math.max(0, seconds));
    const gained = sim.offline(state, seconds);
    const paid = this.paidSeconds_();
    const isLong = seconds >= SHORT_ABSENCE_SECONDS;
    const {ate, ready} = isLong
      ? R.residentsAway(state, seconds, Math.min(seconds, paid))
      : {ate: 0, ready: []};
    this.tellReadyLater_(ready);
    if (gained <= 0) {
      const short = Math.max(0, Math.min(seconds, SHORT_ABSENCE_SECONDS));
      sim.tick(state, short);
      if (!isLong) {
        this.newsToTell_.push(...R.tickResidents(state, short));
      }
    }
    sim.setMoment(state, until, state.zone);
    if (isLong) {
      this.wasPeak_ = sim.isHighTide(state);
    }
    if (gained <= 0) {
      return {gained: 0, minutes: 0, awayMinutes: 0, ate};
    }
    return {
      gained,
      minutes: Math.floor(Math.min(seconds, paid) / SECONDS_PER_MINUTE),
      awayMinutes: Math.floor(seconds / SECONDS_PER_MINUTE),
      ate,
    };
  }

  paidSeconds_() {
    const offline = sim.upLevel(this.state, 'offline');
    return sim.OFFLINE_CAP_SECONDS * (1 + offline);
  }

  tellReadyLater_(uids) {
    const state = this.state;
    const isMoltingByItself = !!(state.res && state.res.auto);
    if (isMoltingByItself) {
      return;
    }
    for (const uid of uids) {
      this.newsToTell_.push({type: 'residentReady', uid});
    }
  }

  claimDaily(date) {
    const offset = date.getTimezoneOffset() * MS_PER_MINUTE;
    const local = date.getTime() - offset;
    return sim.claimDaily(this.state, Math.floor(local / MS_PER_DAY));
  }

  adopt(state) {
    this.state = state;
    this.forgetPassers_();
    this.knowAsleep_();
  }

  knowAsleep_() {
    for (const resident of this.residents()) {
      if (R.isAsleep(this.state, resident)) {
        this.knownAsleep_.add(resident.uid);
      }
    }
  }

  share(state, passers) {
    const isSameWater =
      sim.habOf(state) === sim.habOf(this.state) &&
      (state.springs || 0) === (this.state.springs || 0);
    this.state = state;
    this.newsToTell_ = [];
    if (!isSameWater) {
      this.forgetPassers_();
      this.knowAsleep_();
    }
    if (passers) {
      this.bringBack(passers);
    }
  }

  passers() {
    return {
      visitor: this.visitor && {...this.visitor},
      drifts: this.drifts.map(drift => ({...drift})),
      driftIn: this.driftIn_,
      visitIn: this.visitIn_,
      stirsLeft: this.stirsLeft_,
    };
  }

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

  petResident(uid) {
    const resident = this.resident(uid);
    const wasReady = !!resident && R.isReady(resident);
    const isDone = R.pet(this.state, uid);
    this.noteReady_(resident, wasReady);
    return isDone;
  }

  feedResident(uid) {
    const resident = this.resident(uid);
    const wasReady = !!resident && R.isReady(resident);
    const id = R.feedOne(this.state, uid);
    this.noteReady_(resident, wasReady);
    return id;
  }

  moltResident(uid, from) {
    const slots = R.slots(this.state);
    const molted = R.molt(this.state, uid, from);
    this.noteSlots_(slots, this.newsToTell_);
    return molted;
  }

  setResidentDiet(uid, diet) {
    return R.setDiet(this.state, uid, diet);
  }

  setResidentPortion(uid, portion) {
    return R.setPortion(this.state, uid, portion);
  }

  setAutoMolt(on) {
    R.setAutoMolt(this.state, on);
  }

  renameResident(uid, name) {
    return R.rename(this.state, uid, name);
  }

  releaseResident(uid, form) {
    return R.release(this.state, uid, form);
  }

  reset(now) {
    this.adopt(sim.newState(now));
  }
}
