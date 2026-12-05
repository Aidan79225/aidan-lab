/**
 * @fileoverview The game as Claude runs it: one session kept in memory,
 * saved to the store, moved on by a clock, and told to the player in toasts.
 */

import * as sim from '../../domain/sim.js';
import {Session} from '../../application/session.js';
import {
  decodeSave,
  encodeSave,
  restoreState,
  secondsAway,
} from '../../application/save.js';
import {isLanguage, makeTranslator} from '../../presenter/translator.js';
import {creatureIcon, pictureKey, poolPicture} from './pool_picture.js';

/**
 * What the store keeps: the pool, the language, which sitting at the pool
 * wrote it and who was passing. A copied save carries the first two only.
 */
type Save = {
  st: {last?: number} | null;
  lang: string;
  by?: string;
  /** Whoever was passing, for the other sessions to see the same. */
  passing?: object;
};

/**
 * Where a save is kept. Every session keeps the one save there, so each
 * reading says which version it read, and a save is only kept over the
 * version its writer last read.
 */
export type SaveStore = {
  read(): Promise<{save: unknown; version: number}>;
  write(
    save: unknown,
    version: number,
  ): Promise<{isKept: boolean; version: number}>;
};

/**
 * A save signed within this many seconds is of a session still at the pool,
 * which saves far more often than that.
 */
const JOIN_WITHIN = 60;

/** How often a thing done to the pool is tried against other sessions. */
const PLAY_TRIES = 4;

/**
 * What time passing brings that the other sessions should hear of at once:
 * who came and went, and what the pool gained by it. Each session draws its
 * own lots for these, and the first to save is the one the rest follow.
 */
const NEWS = new Set([
  'driftSpawned',
  'driftCollected',
  'visitorArrived',
  'visitorLeft',
  'achievement',
  'habitatOpened',
]);

/** @return A name for one sitting at the pool, unlike any other's. */
function newSitting(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/** @return What tells one save from every other. */
function stampOf(save: Save | null): string {
  return save ? `${save.by}:${save.st?.last}` : '';
}

/** A happening worth a word to the player. */
export type Notice = {text: string};

type Translate = (key: string, ...values: unknown[]) => string;

/**
 * The pool as the pane shows it, in as many characters as an SVG element is
 * safely given.
 */
const PANE_PICTURE = {width: 640, height: 400, limit: 120000};

/**
 * The pool as it lies behind the conversation: calm, and short enough that
 * the app, which writes a backdrop out again at greater length wherever it
 * shows it still, stays within what an SVG element may hold.
 */
const BACKDROP_PICTURE = {
  width: 800,
  height: 500,
  isCalm: true,
  limit: 100000,
};

/** The side of a creature's portrait beside its name, in pixels. */
export const PORTRAIT_SIZE = 40;

type Frame = typeof PANE_PICTURE | typeof BACKDROP_PICTURE;

/** How many the shop buys at once, by the name the pane gives each mode. */
export const BUY_MODES: Readonly<Record<string, number>> = {
  '1': 1,
  '10': 10,
  max: Infinity,
};

/** The pages of the pane. */
export type Tab = 'shop' | 'pearls' | 'decor' | 'deeds' | 'save';

/** The game, and everything the pane needs to show and steer it. */
export class Game {
  session = new Session(sim.newState(Date.now()));
  language = 'en';
  mode = '1';
  tab: Tab = 'shop';
  /** What the game last had to say, for the pane to show. */
  word = '';
  readonly t: Translate = makeTranslator(() => this.language);
  private lastTick = Date.now();
  /** This sitting, as its saves are signed. */
  private readonly sitting = newSitting();
  /** The version of the save last read, over which the next is kept. */
  private version = 0;
  /** The last save taken up from the store. */
  private taken = '';
  /** Whether the store has been read: until it has, nothing is saved. */
  private hasRead = false;
  /** Whether time passing brought something the other sessions await. */
  private hasNews = false;
  private pictures = new Map<string, string>();
  private icons = new Map<string, string>();

  constructor(private readonly store: SaveStore) {}

  get state() {
    return this.session.state;
  }

  /** Reads the save, and pays for the time spent away. */
  async load(now: number): Promise<Notice[]> {
    const kept = await this.store.read();
    const save = kept.save as Save | null;
    this.version = kept.version;
    this.taken = stampOf(save);
    this.hasRead = true;
    const state = restoreState(save?.st, now);
    if (!state) {
      return [];
    }
    if (save?.by && save.passing && secondsAway(state, now) < JOIN_WITHIN) {
      // another session is at this pool now: sit down beside it, with
      // whoever is passing, and let the moment since its save pass here too
      this.session.share(state, save.passing);
      this.setLanguage(save.lang);
      this.lastTick = Math.min(now, save.st?.last ?? now);
      return this.tick(now);
    }
    return this.adopt(state, save?.lang, now);
  }

  /**
   * Takes up the pool as another session left it, if one has saved since
   * this one last looked: every session plays the one pool.
   * @return Whether the pool was taken up afresh.
   */
  async sync(now: number): Promise<boolean> {
    if (!this.hasRead) {
      // the store could not be read when the session began: begin now
      try {
        await this.load(now);
      } catch {
        return false;
      }
      return true;
    }
    let kept;
    try {
      kept = await this.store.read();
    } catch {
      // a store too busy to be read has no news: the next look will tell
      return false;
    }
    const save = kept.save as Save | null;
    this.version = kept.version;
    const stamp = stampOf(save);
    // a save nobody signed is from a version that never looked at the
    // store, each session saving a pool of its own: it is not followed
    if (!save?.by || save.by === this.sitting || stamp === this.taken) {
      return false;
    }
    const state = restoreState(save.st, now);
    if (!state) {
      return false;
    }
    this.taken = stamp;
    this.session.share(state, save.passing);
    this.setLanguage(save.lang);
    // the time since that save was made has still to pass here
    this.lastTick = Math.min(now, save.st?.last ?? now);
    return true;
  }

  private setLanguage(language: unknown): void {
    if (typeof language === 'string' && isLanguage(language)) {
      this.language = language;
    }
  }

  private adopt(state: object, language: unknown, now: number): Notice[] {
    const away = secondsAway(state, now);
    this.session.adopt(state);
    this.setLanguage(language);
    this.lastTick = now;
    const {gained, minutes} = this.session.welcomeBack(away);
    if (gained <= 0) {
      return [];
    }
    const span =
      minutes >= 60
        ? `${Math.floor(minutes / 60)}${this.t('h')} ${minutes % 60}${this.t('m')}`
        : `${minutes}${this.t('m')}`;
    return [{text: this.t('backBody', span, sim.fmt(gained))}];
  }

  /**
   * @return Whether the save was kept: it is not when another session has
   *     saved since this one last looked, whose pool `sync` then takes up.
   */
  async save(now: number): Promise<boolean> {
    if (!this.hasRead) {
      // nothing is saved over a store that has not been read
      return false;
    }
    this.state.last = now;
    const written = await this.store.write(this.snapshot(), this.version);
    this.version = written.version;
    return written.isKept;
  }

  /**
   * Does one thing to the pool every session shares, and saves it.
   * @return Whether it was kept; where other sessions kept saving first it is
   *     not, and the next look at the store takes up their pool.
   */
  async play(change: () => void, now: number): Promise<boolean> {
    await this.sync(now);
    change();
    for (let tries = 0; tries < PLAY_TRIES; tries++) {
      if (await this.save(now)) {
        return true;
      }
      // another session saved in that moment: do it to the pool as they left
      // it, to whoever is passing there
      if (await this.sync(now)) {
        change();
      }
    }
    return false;
  }

  /** @return Whether something happened that the other sessions await. */
  takeNews(): boolean {
    const hadNews = this.hasNews;
    this.hasNews = false;
    return hadNews;
  }

  private snapshot(): Save {
    return {
      st: this.state,
      lang: this.language,
      by: this.sitting,
      passing: this.session.passers(),
    };
  }

  /** The save as text, to carry to the web game or another computer. */
  exportSave(now: number): string {
    this.state.last = now;
    return encodeSave({st: this.state, lang: this.language});
  }

  /** Takes up a save made here or by the web game. */
  importSave(text: string, now: number): Notice[] | null {
    const save = decodeSave(text) as Save | null;
    const state = restoreState(save?.st, now);
    return state ? this.adopt(state, save?.lang, now) : null;
  }

  /** Lets the time since the last call pass, and tells what happened. */
  tick(now: number): Notice[] {
    const seconds = Math.max(0, Math.min((now - this.lastTick) / 1000, 60));
    this.lastTick = now;
    const notices: Notice[] = [];
    for (const event of this.session.advance(seconds)) {
      this.hasNews ||= NEWS.has(event.type);
      const text = this.describe(event);
      if (text) {
        notices.push({text});
      }
    }
    return notices;
  }

  private describe(event: {
    type: string;
    id?: string;
    achievement?: {kind: string; n: number};
  }): string {
    const t = this.t;
    switch (event.type) {
      case 'bloom':
        return t('toastBloom');
      case 'peak':
        return t(sim.habOf(this.state) === 'reef' ? 'toastSun' : 'toastHigh');
      case 'visitorArrived':
        return t('hintGuest');
      case 'achievement': {
        const deed = event.achievement!;
        return t('toastAch', t('ach_' + deed.kind, sim.fmt(deed.n)));
      }
      case 'habitatOpened':
        return t('habBody', this.state.pearls).split('\n')[0] ?? '';
      default:
        return '';
    }
  }

  /** Hands over the day's shells, if they have not been taken. */
  claimDaily(date: Date): Notice[] {
    const gift = this.session.claimDaily(date);
    if (!gift) {
      return [];
    }
    const text = this.t('dailyBody', gift.streak, gift.shells);
    return [{text: text.split('\n').slice(0, 2).join(' ')}];
  }

  buy(id: string): void {
    const t = this.t;
    const mode = BUY_MODES[this.mode] ?? 1;
    const {count, firstEver, milestone} = this.session.buy(id, mode);
    if (!count) {
      return;
    }
    this.word = milestone
      ? t('toastMile', t(id), milestone)
      : firstEver
        ? t('toastNew', t(id))
        : '';
  }

  expand(): void {
    if (this.session.expand()) {
      this.word = this.t('toastExpand');
    }
  }

  greet(): void {
    const visitor = this.session.visitor;
    const left = this.session.greet();
    if (!left || !visitor) {
      return;
    }
    const t = this.t;
    const key = left.pearl
      ? 'toastGuestPearl'
      : left.bloom && this.state.bloom >= 1
        ? 'toastGuestBloom'
        : 'toastGuest';
    this.word = t(key, t(visitor.id)) + t('plusShells', left.shells);
  }

  catchBubble(): void {
    const drift = this.session.drifts[0];
    if (drift) {
      this.word = '+' + sim.fmt(this.session.collectDrift(drift));
    }
  }

  tap(): void {
    this.word = '+' + sim.fmt(this.session.tap());
  }

  springTide(): void {
    const gain = this.session.springTide();
    if (gain > 0) {
      this.word = this.t('springBody', gain, sim.pearlCap(this.state))
        .split('\n')
        .slice(0, 2)
        .join(' ');
    }
  }

  goTo(habitat: string, now: number): void {
    const gained = this.session.goTo(habitat, now);
    if (gained > 0) {
      this.word = this.t('awayBody', sim.fmt(gained));
    }
  }

  upgrade(id: string): void {
    if (sim.upgrade(this.state, id)) {
      const t = this.t;
      this.word = t('toastUp', t('up_' + id), sim.upLevel(this.state, id));
    }
  }

  /** Buys an ornament and sets it down somewhere on the sand. */
  decorate(id: string): void {
    const at = sim.decorate(this.state, id);
    if (at < 0) {
      return;
    }
    const piece = this.state.decor[at];
    piece.x = 0.08 + Math.random() * 0.84;
    piece.y = 0.15 + Math.random() * 0.75;
    this.word = this.t('d_' + id);
  }

  putAway(id: string): void {
    sim.undecorate(this.state, id);
  }

  toggleLanguage(): void {
    this.language = this.language === 'zh' ? 'en' : 'zh';
  }

  /**
   * Names the look of the pool behind the conversation; it changes exactly
   * when that picture would.
   */
  backdropKey(): string {
    return pictureKey(this.session, true);
  }

  /** The pool as the pane shows it, moving on from `now`. */
  panePicture(now: number): string {
    return this.picture('pane', PANE_PICTURE, now);
  }

  /** The pool as it lies behind the conversation, moving on from `now`. */
  backdropPicture(now: number): string {
    return this.picture('backdrop', BACKDROP_PICTURE, now);
  }

  /** A creature's small portrait, as the web page's shop shows it. */
  icon(id: string): string {
    const kept = this.icons.get(id);
    if (kept !== undefined) {
      return kept;
    }
    const made: string = creatureIcon(id, PORTRAIT_SIZE);
    this.icons.set(id, made);
    return made;
  }

  // A picture is kept until the pool looks different: it moves by itself,
  // and the app keeps a frame going only while its source stays the same.
  private picture(use: string, frame: Frame, now: number): string {
    const isCalm = 'isCalm' in frame;
    const key = use + pictureKey(this.session, isCalm);
    const kept = this.pictures.get(key);
    if (kept !== undefined) {
      return kept;
    }
    const made = poolPicture(this.session, {...frame, time: now / 1000});
    // one picture for each use is all that is worth keeping
    for (const old of this.pictures.keys()) {
      if (old.startsWith(use)) {
        this.pictures.delete(old);
      }
    }
    this.pictures.set(key, made);
    return made;
  }
}
