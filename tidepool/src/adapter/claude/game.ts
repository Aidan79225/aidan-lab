/**
 * @fileoverview The game as Claude runs it: one session kept in memory,
 * saved to the store, moved on by a clock, and told to the player in toasts.
 */

import * as sim from '../../domain/sim.js';
import {Session} from '../../application/session.js';
import {
  HOURLY,
  backupsOf,
  isHourlyDue,
  withBackup,
} from '../../application/backups.js';
import {
  decodeSave,
  encodeSave,
  restoreState,
  secondsAway,
} from '../../application/save.js';
import {
  isLanguage,
  makeTranslator,
  spanText,
} from '../../presenter/translator.js';
import {
  creatureIcon,
  effectSeconds,
  effectsPicture,
  pictureKey,
  poolPicture,
  spotsIn,
} from './pool_picture.js';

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

/** A save as it stood at one moment, and why it was kept. */
export type Backup = {at: number; why: string; save: Save};

/** How often a session looks whether the hourly backup is due. */
const BACKUP_LOOK_MS = 5 * 60 * 1000;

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

/** A mark of something just done, where it is in the pane's picture. */
type Effect = {
  kind: 'float' | 'heart' | 'ripple';
  x: number;
  y: number;
  /** In seconds. */
  born: number;
  text?: string;
  isBig?: boolean;
  /** A heart's size. */
  q?: number;
};

type Spot = {x: number; y: number};

/** A copy of something a save is made of, sharing nothing with it. */
function structuredCloneOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

/** The most marks kept at once. */
const EFFECTS_KEPT = 24;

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

  /** The pool as it was before a change, to keep once the change is. */
  private before: Backup | null = null;
  /** What was just done, for the pane to show over the pool. */
  private effects: Effect[] = [];
  /** When whatever is being done now was done, in milliseconds. */
  private doneAt = Date.now();
  private lastBackupLook = 0;
  /** When each backup last listed was made, in the order they were shown. */
  private listed: number[] = [];

  /**
   * @param store Where the save is kept.
   * @param behind Where the saves behind it are kept.
   */
  constructor(
    private readonly store: SaveStore,
    private readonly behind: SaveStore,
  ) {}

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
    const span = spanText(this.t, minutes);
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
    if (written.isKept) {
      // refused, it is a look at the store that says what is there now
      this.version = written.version;
    }
    return written.isKept;
  }

  /**
   * Does one thing to the pool every session shares, and saves it.
   * @return Whether it was kept; where other sessions kept saving first it is
   *     not, and the next look at the store takes up their pool.
   */
  async play(change: () => void, now: number): Promise<boolean> {
    await this.sync(now);
    this.before = null;
    this.doneAt = now;
    // done over on another pool, it is still answered once
    const answered = new Set(this.effects);
    change();
    for (let tries = 0; tries < PLAY_TRIES; tries++) {
      // a store too busy to be written to has not kept it either
      if (await this.save(now).catch(() => false)) {
        await this.keepBefore();
        return true;
      }
      // another session saved in that moment: do it to the pool as they left
      // it, to whoever is passing there
      if (await this.sync(now)) {
        this.effects = this.effects.filter(effect => answered.has(effect));
        change();
      }
    }
    // not kept: let go of it, and take the pool up as the others left it
    this.before = null;
    this.effects = this.effects.filter(effect => answered.has(effect));
    this.hasRead = false;
    await this.sync(now);
    return false;
  }

  /**
   * Remembers the pool as it is, ahead of a change that undoes a great deal:
   * once that change is saved, this is kept behind it.
   */
  private remember(why: string, now: number): void {
    const save = {st: this.state, lang: this.language};
    this.before = {at: now, why, save: structuredCloneOf(save)};
  }

  private async keepBefore(): Promise<void> {
    const backup = this.before;
    this.before = null;
    if (backup) {
      await this.keep(backup);
    }
  }

  /**
   * Keeps one more backup, if it `isWanted` beside those there are. The
   * hourly one is let go where another session kept one in that moment or
   * the store is too busy: theirs is as good, and it is looked at again
   * later. Any other is of a pool about to be gone, so it is tried again.
   */
  private async keep(
    backup: Backup,
    isWanted: (kept: Backup[]) => boolean = () => true,
  ): Promise<void> {
    for (let tries = 0; tries < PLAY_TRIES; tries++) {
      try {
        const read = await this.behind.read();
        const kept = backupsOf(read.save) as Backup[];
        if (!isWanted(kept)) {
          return;
        }
        const all = withBackup(kept, backup);
        if ((await this.behind.write(all, read.version)).isKept) {
          return;
        }
      } catch {
        // too busy to be read or written: tried again, if it is worth it
      }
      if (backup.why === HOURLY) {
        return;
      }
    }
  }

  /** Keeps the hourly backup when it is due, looking only now and then. */
  async backUpIfDue(now: number): Promise<void> {
    if (!this.hasRead || now - this.lastBackupLook < BACKUP_LOOK_MS) {
      return;
    }
    this.lastBackupLook = now;
    const save = {st: this.state, lang: this.language};
    const backup = {at: now, why: HOURLY, save: structuredCloneOf(save)};
    // whether it is due is asked of the very list it is added to
    await this.keep(backup, kept => isHourlyDue(kept, now));
  }

  /** @return The backups, newest first; null if they cannot be read now. */
  async backups(): Promise<Backup[] | null> {
    try {
      return backupsOf((await this.behind.read()).save) as Backup[];
    } catch {
      return null;
    }
  }

  /**
   * @return The backup that had this number when they were last listed, so
   *     that one kept since does not make it mean another; undefined if
   *     there is none, null if they cannot be read now.
   */
  async backupNumbered(n: number): Promise<Backup | undefined | null> {
    const backups = await this.backups();
    if (backups === null) {
      return null;
    }
    if (this.listed.length === 0) {
      this.listed = backups.map(backup => backup.at);
    }
    const at = this.listed[n - 1];
    return backups.find(backup => backup.at === at);
  }

  /** @return The backups as lines to read, each with the number it has. */
  listBackups(backups: readonly Backup[], now: number): string[] {
    const t = this.t;
    this.listed = backups.map(backup => backup.at);
    return backups.map((backup, i) => {
      const minutes = Math.max(0, Math.floor((now - backup.at) / 60000));
      const span = spanText(t, minutes);
      const state = restoreState(backup.save.st, now);
      const pool = state
        ? `${sim.fmt(state.n)} · ${t('backupLives', sim.total(state))}`
        : '?';
      const why = t('backup_' + backup.why);
      return `${i + 1}. ${t('backupAgo', span)} · ${why} · ${pool}`;
    });
  }

  /** Takes the pool back to a backup; what it was is kept behind it. */
  restore(backup: Backup, now: number): Notice[] | null {
    const state = restoreState(backup.save.st, now);
    if (!state) {
      return null;
    }
    this.remember('restore', now);
    return this.adopt(state, backup.save.lang, now);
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
    if (!state) {
      return null;
    }
    this.remember('load', now);
    return this.adopt(state, save?.lang, now);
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
    const spot = this.spots().water(0.3 + 0.4 * Math.random(), 0.9);
    this.answer(spot, `+${count} ${t(id)}`);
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
    const spot = this.spots().visitor(visitor);
    this.answer(spot, '+' + sim.fmt(left.n), true);
    const {q, ...above} = this.spots().heart(spot);
    this.mark('heart', above, {q});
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
      const spot = this.spots().drift(drift);
      this.word = '+' + sim.fmt(this.session.collectDrift(drift));
      this.answer(spot, this.word, true);
    }
  }

  tap(): void {
    this.word = '+' + sim.fmt(this.session.tap());
    const spots = this.spots();
    const spot = spots.water(
      0.3 + 0.4 * Math.random(),
      0.2 + 0.5 * Math.random(),
    );
    this.answer(spot, this.word);
  }

  private spots(): ReturnType<typeof spotsIn> {
    return spotsIn(this.session, PANE_PICTURE);
  }

  private mark(kind: Effect['kind'], spot: Spot, more: object = {}): void {
    this.effects.push({kind, ...spot, born: this.doneAt / 1000, ...more});
    // a run of taps leaves only its last few marks
    if (this.effects.length > EFFECTS_KEPT) {
      this.effects.splice(0, this.effects.length - EFFECTS_KEPT);
    }
  }

  /** Answers something done at `spot`: a ring there, and what it came to. */
  private answer(spot: Spot, text: string, isBig = false): void {
    this.mark('ripple', spot);
    this.mark('float', spot, {text, isBig});
  }

  /**
   * What was just done, as a picture to lie over the pane's pool and go on
   * from `now`; empty when there is nothing left of it to see.
   */
  effectsPicture(now: number): string {
    const time = now / 1000;
    this.effects = this.effects.filter(
      effect => time - effect.born < effectSeconds(effect.kind),
    );
    if (this.effects.length === 0) {
      return '';
    }
    return effectsPicture(this.effects, {...PANE_PICTURE, time});
  }

  springTide(now: number): void {
    this.remember('spring', now);
    const gain = this.session.springTide();
    if (gain <= 0) {
      this.before = null;
    }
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
