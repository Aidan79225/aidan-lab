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
  standAt,
} from '../../application/save.js';
import {
  asleepNews,
  fedNews,
  moltNews,
  readyNews,
  residentName,
} from '../../presenter/nest.js';
import {presentFollowed} from '../../presenter/next_step.js';
import {presentTimeAway} from '../../presenter/time_away.js';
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
  castKey,
  isThinned,
  wantsIn,
  residentIcon,
  spotsIn,
  uncovered,
} from './pool_picture.js';
import {COVERS, PICTURE, TM_SPAN} from './stage.js';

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

/**
 * A session whose clock stood still this many seconds, the computer asleep
 * under it, was away for them: under a minute the rules pay nothing for an
 * absence, and the time simply passes.
 */
const AWAY_AFTER = 60;

/**
 * Alone at the pool, a session looks at the store on one pass of its clock
 * in this many: nobody is there whose play it could miss. A session that
 * sits down beside it saves at once, and is seen within that many passes.
 */
const LOOK_ALONE_EVERY = 2;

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
  'eggLaid',
  'residentReady',
  'residentMolted',
  'slotOpened',
  'note',
]);

/**
 * @return How many minutes east of UTC the clock of the machine this runs on
 *     stands at the moment `ms`, summer time included.
 */
const zoneOfMachine = (ms: number): number => -new Date(ms).getTimezoneOffset();

/**
 * How much each piece of Claude's work stirs the water: a tool call that
 * ran, and a turn answered, which is worth a few. How much stirring the
 * water takes is the session's to say.
 */
export const STIRS: Readonly<Record<'tool' | 'turn', number>> = {
  tool: 1,
  turn: 3,
};

/** The most work remembered between two looks at the pool. */
const MOST_HEARD = 1000;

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
 * shows it still, stays within what an SVG element may hold. Each one is
 * still, the pool at one moment: a picture that moves by itself is drawn
 * afresh at every frame the screen shows, the whole window of it, on the
 * thread the app answers typing on. A new one is painted instead as often as
 * the engine redraws a backdrop.
 */
const BACKDROP_PICTURE = {
  // the size the stage's shader reads it at (stage.js)
  ...PICTURE,
  isCalm: true,
  isStill: true,
  limit: 100000,
};

/**
 * How long each still picture of the backdrop shows: ten a second, as often
 * as the engine redraws one.
 */
export const BACKDROP_FRAME_MS = 100;

/**
 * The stage's picture (stage.js): the backdrop's, with every creature and
 * all that moves by the clock left out of the pool for the GPU to draw. It
 * is long, and holds the GPU's place for as long as it shows: a new one
 * starts the GPU over.
 */
const STAGE_PICTURE = {...BACKDROP_PICTURE, limit: 120000, isStaging: true};

/**
 * When the stage paints a new picture, which starts the GPU over, with a
 * pause the creatures stand still for: once its creatures have looked
 * different for a moment (so that a run of changes makes one picture; for
 * the bubble of what a kind wants alone, a longer moment; for a kind shown
 * fewer alone, as after a meal, minutes, so that the meals of a while make
 * one picture), no sooner than a while after the last one. The tide, the
 * bloom and the light of the day make none: the GPU draws them from the
 * clock. A new picture under a running shader sets the shader's `time`
 * back to nought (measured in the desktop app), so each picture is painted
 * for the moment its shader starts over on it: one under a cover for the
 * moment its cover comes off (`STAGE_COVER_S`), one with no cover for a
 * moment after it is handed over (`STAGE_AHEAD_MS`). That moment is an
 * allowance kept from before, not a measured time: the swap was seen to be
 * quick and how quick was not timed, so a picture with no cover may show
 * the pool up to this far ahead, which the count of drift does not see.
 */
const STAGE_SETTLE_MS = 1500;
const STAGE_WANTS_MS = 10000;
const STAGE_FEWER_MS = 5 * 60 * 1000;
const STAGE_FEWEST_MS = 5000;
const STAGE_AHEAD_MS = 1000;

/**
 * The furthest on from the pool's own moment a picture is taken to be, in
 * seconds: past it the pool's time has stopped passing, and its residents'
 * meals are shown as they were left.
 */
const MOST_AHEAD_S = 10;

/**
 * The GPU runs the day and the tide on by itself from the moment its
 * picture was painted for. Where the player's clock has come this many
 * seconds apart from that (the machine's clock set, back or on; summer time
 * come or gone; a journey to another zone), the picture is painted anew,
 * for that alone no sooner than so long after the last time: a light a
 * little out of step does no harm, and a pool starting over every few
 * seconds would. Nothing the pool does sets it adrift: a spring tide, a
 * save taken up and time away move neither the day nor the sea.
 */
const STAGE_DRIFT_S = 8;
const STAGE_DRIFT_FEWEST_MS = 60 * 1000;

/**
 * The longest one picture of the stage stays up: the GPU counts its seconds
 * in numbers that grow coarse after hours, so its picture is painted anew
 * before they do.
 */
const STAGE_LONGEST_MS = 60 * 60 * 1000;

/**
 * @param ms A moment, in milliseconds.
 * @return The painter's clock then, in seconds, as the backdrop's pictures
 *     are handed it: wrapped to `TM_SPAN`, which the stage's dots can say and
 *     its shader count on from. Once in that long the scenery skips; the
 *     pane's pictures, whose marks are born by the clock, keep it whole.
 */
function pictureTime(ms: number): number {
  const span = TM_SPAN * 1000;
  return (((ms % span) + span) % span) / 1000;
}

/**
 * How long the stage goes unasked before it is taken to have been away: a
 * stage come back to, its GPU started over anyway, shows its creatures as
 * they are now at once, under a cover for its full time from then
 * (`STAGE_COVER_S`), whatever was left of a cover it had.
 *
 * Why half a second: while a backdrop is not shown its hook is not asked,
 * and while it shows it is asked ten times a second, so a gap is the one
 * sign the game has of a session switched from and back to, and this long
 * is five asks missed. At three seconds (up to 0.5.3) a session come back
 * to sooner, as when several are gone through quickly, was not taken to
 * have been away: it handed the picture it had, its cover off or nearly,
 * to a shader starting from nothing, and the app showed the pool with
 * nobody in it and the den (seen in the desktop app). At one second two
 * sessions gone between every six tenths of a second, or a stage hidden
 * for seven tenths, would still have done so.
 *
 * What it costs: a stage that shows all the while and goes unasked for
 * over half a second, the app's engine busy, goes under a cover again for
 * the cover's time though its shader plays. A pool that stands still a
 * moment is the lesser harm than the den. Should the pool be seen to stand
 * still while one works, this is the number to move.
 *
 * What it does not mend: a session switched from and back to within this
 * long (hidden, with the tenth of a second between asks, for under about
 * four tenths of a second) is not told from one that showed all the
 * while, and hands its picture bare. And not measured in the app: how
 * often it asks a showing stage whose window is hidden or minimised. A
 * hidden window's timers are slowed to about one a second, and if the
 * hook is asked so, every ask is a start, a whole picture painted under a
 * cover that never comes off, once a second for as long as it lasts.
 */
const STAGE_AWAY_MS = 500;

/**
 * How long a stage may go unasked, in milliseconds, before it counts as
 * away while the app is still taking up a picture just handed to it. A new
 * picture is some seventy thousand characters to parse and a shader to
 * start, and the app may well not ask again for over half a second: held
 * to `STAGE_AWAY_MS` there, every picture would be taken for a stage come
 * back to and answered with another, each as slow to take up as the last,
 * without end: a still picture some times a second where a shader should
 * play (seen in the desktop app under 0.6.0). So the short time holds only
 * once the asks have come close together again since the last new picture;
 * until then it is this, the time 0.5.3 had and the app was seen to keep.
 */
const STAGE_SETTLING_MS = 3000;

/**
 * How many of its usual gaps between two asks a stage may go unasked
 * before it counts as away. The hook moves its frame ten times a second,
 * but the app asks for the backdrop as it sees fit: measured in the desktop
 * app (0.6.3, the store's `watch`), twice a second, the gaps 510 to 570
 * ms, just past `STAGE_AWAY_MS`. Held to that number alone, nearly every
 * ask was a stage come back to: two to six new pictures every ten seconds,
 * most under a cover, and a shader that never got to play. So the time a
 * stage may go unasked is this many of the gaps the app has been keeping,
 * and `STAGE_AWAY_MS` at the least.
 */
const STAGE_AWAY_GAPS = 2.5;

/** How much of the usual gap between asks the newest one makes up. */
const STAGE_GAP_WEIGHT = 0.2;

/**
 * How long the picture the stage starts on lies under a cover, in seconds.
 * Until a shader first draws, the app shows the picture under it as it is,
 * which for the stage's own is the pool with nobody in it and the den at
 * its foot: so a picture that starts a shader (the first, one come back to,
 * one for another shader file) carries a cover over all of it, the pool as
 * a plain picture shows it (pool_picture.js). After this long the stage
 * takes the cover off: it hands the same picture without it (`uncovered`:
 * a second source, letter for letter the picture under the cover), played
 * by the same shader file with the same values. The swap is quick, but the
 * shader starts over on the new source all the same, its `time` at nought
 * again (measured in the desktop app): so a covered picture says, in its
 * dots, the day, the tide and the painter's clock as they are when the cover
 * comes off, this long after the paint, and its cover shows that very
 * moment. The creatures stand still under the cover and go on from where
 * they stood.
 *
 * Why 2.2: once a backdrop shows again, the app takes between a second and
 * a half and two seconds before a shader first draws, whatever the
 * shader's size or the picture's weight (timed with a probe mod): a
 * picture changed 1 s or 1.5 s after it came showed bare before the shader
 * drew, and one changed 2 s or 2.5 s after did not. This is just past that
 * time, so the still pause is as short as the app allows. The stage's own
 * cover of this length was then watched in the desktop app, on one switch
 * back to a session after a while: the still pool with its creatures, then
 * the pool playing, and no den. (Sessions gone through quickly did show
 * the den: that was the time a stage counts as away, `STAGE_AWAY_MS`, not
 * this.)
 *
 * The picture holds nothing that moves: one that hid its own cover, by a
 * style's rule and a timed change, was seen in the desktop app (at 90 to
 * 130 KB) to keep the CPU busy and not to uncover, the pool frozen under
 * it. A clock set back counts the time from where it then is, so the cover
 * comes off that long after at the latest, and may then go later than the
 * moment its dots say, by no more than its own length; once off it stays
 * off. Once a shader draws, a new picture under it leaves the last frame
 * up until the next, and needs no cover. No picture follows a start sooner
 * than `STAGE_FEWEST_MS`, which must stay longer than this.
 */
const STAGE_COVER_S = 2.2;

/**
 * What the stage's picture is painted under where it starts a shader: how
 * far on from the picture's own moment the cover shows the pool, which is
 * no way at all, since the picture's own moment is the one the cover comes
 * off at, where the shader starts over and counts on from; and the most
 * characters the app takes an Svg's source in, cover and all.
 */
const STAGE_COVERED = {lead: 0, limit: 131072};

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

/**
 * A picture of the pool in the pane: the look it is of, what it is called
 * for those who cannot see it, and since when it has been shown.
 */
export type Shown = {key: string; source: string; alt: string; since: number};

/**
 * How long the picture before stays beside a new one, in milliseconds. The
 * app does not say when a frame has loaded, so this is a generous guess.
 */
const HANDOVER_MS = 1500;

/** A pane drawn every second and not asked for this long is not on show. */
const UNSEEN_MS = 5000;

/** How many the shop buys at once, by the name the pane gives each mode. */
export const BUY_MODES: Readonly<Record<string, number>> = {
  '1': 1,
  '10': 10,
  max: Infinity,
};

/** The pages of the pane. */
export type Tab = 'shop' | 'nest' | 'pearls' | 'decor' | 'deeds' | 'save';

/** A resident as the save holds it, as far as the pane needs. */
type Resident = {uid: string; form: string; name: number | string};

/** Something that happened while time passed, as the session tells it. */
type GameEvent = {
  type: string;
  id?: string;
  uid?: string;
  from?: string;
  to?: string;
  achievement?: {kind: string; n: number};
};

/** The game, and everything the pane needs to show and steer it. */
export class Game {
  session = new Session(sim.newState(Date.now()));
  language = 'en';
  mode = '1';
  tab: Tab = 'shop';
  /** What the game last had to say, for the pane to show. */
  word = '';
  /**
   * The resident the residents' page shows, by uid; the first where it is
   * not there. Not saved: it is this pane's own.
   */
  nestPick = '';
  /** The resident whose return to the sea is being asked about, or ''. */
  releasing = '';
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
  /** The latest save another session signed, in milliseconds. */
  private companyAt = -Infinity;
  /** Passes of the clock since the store was last looked at. */
  private unlooked = 0;
  /** Whether time passing brought something the other sessions await. */
  private hasNews = false;
  /** Stirs heard of and not yet given to the water. */
  private heard = 0;
  /** Stirs the water took that no kept save holds yet. */
  private unkept = 0;
  /**
   * What is to be said of time away that this session paid for and no save
   * has kept yet: several sessions may each pay for the one absence, and
   * only the one whose save is kept tells of it.
   */
  private backUnkept: Notice[] = [];
  /**
   * What came of time let pass ahead of something done (`play`), still to
   * be told: the next `tick` tells it first.
   */
  private untold: Notice[] = [];
  /** The same, once a save has kept what was paid: still to be told. */
  private backKept: Notice[] = [];
  /** The backdrop last painted, and its moment. */
  private backdrop: {at: number; source: string} | null = null;
  /** The stage's picture, what it shows (its creatures, and the kind whose
   * want), when it was painted, the cover its shader is to declare for its
   * creatures, the player's clock then (`poolClock`), and how long it has
   * played since, in milliseconds: what its shader has added to that
   * clock. */
  private stage: {
    cast: string;
    wants: string;
    source: string;
    since: number;
    cover: number;
    clock: number;
    played: number;
  } | null = null;
  /** A look of the creatures the stage has not painted yet, since when, and
   * how long it is to hold before it is painted. */
  private stageWaiting: {look: string; since: number; settle: number} | null =
    null;
  /** When the stage last painted a picture for its clock alone. */
  private stageDriftAt = -Infinity;
  /** When the stage was last asked for its picture. */
  private stageAskedAt = -Infinity;
  /**
   * Whether the asks have come close together since the stage last handed
   * a new picture: until then the app may be slow to ask again.
   */
  private isStageSteady = false;
  /**
   * The gap the app has been keeping between two asks for the stage, in
   * milliseconds; null before it has kept any.
   */
  private stageUsualGap: number | null = null;
  /** What the shader that plays the stage declares its creatures cover
   * (one of `COVERS`, which says which file it is), once one plays. */
  private stagePlays: number | null = null;
  // the pane's pool: the picture in each of its two places, and which of
  // them holds the pool as it looks now
  private shown: [Shown | null, Shown | null] = [null, null];
  private newest: 0 | 1 = 0;
  private askedAt = 0;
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
   * @param zoneAt How many minutes east of UTC the player's clock stands at
   *     a moment: the machine's own, unless said.
   */
  constructor(
    private readonly store: SaveStore,
    private readonly behind: SaveStore,
    private readonly zoneAt: (ms: number) => number = zoneOfMachine,
  ) {
    this.keepTime(this.lastTick);
  }

  /**
   * Puts the pool at `now` on the player's clock. The rules read no clock:
   * this is where they are handed it, after whatever time has passed has
   * been let pass.
   */
  private keepTime(now: number): void {
    this.session.keepTime(now, this.zoneAt(now));
  }

  get state() {
    return this.session.state;
  }

  /**
   * Reads the save, and pays for the time spent away. What that came to is
   * not told here: `takeReturn` has it once a save has kept it.
   */
  async load(now: number): Promise<Notice[]> {
    const kept = await this.store.read();
    const save = kept.save as Save | null;
    this.version = kept.version;
    this.taken = stampOf(save);
    this.hasRead = true;
    this.meet(save, now);
    const state = restoreState(save?.st, now);
    if (!state) {
      return [];
    }
    // whatever was owed for the pool this one takes the place of went with it
    this.backUnkept = [];
    if (save?.by && save.passing && secondsAway(state, now) < JOIN_WITHIN) {
      // another session is at this pool now: sit down beside it, with
      // whoever is passing, and let the moment since its save pass here too
      this.session.share(state, save.passing);
      this.stirAgain();
      this.setLanguage(save.lang);
      this.lastTick = Math.min(now, save.st?.last ?? now);
      return this.tick(now);
    }
    this.owe(this.adopt(state, save?.lang, now));
    return [];
  }

  /** Notes when a save was signed, if another session signed it. */
  private meet(save: Save | null, now: number): void {
    if (save?.by && save.by !== this.sitting) {
      this.companyAt = Math.max(this.companyAt, save.st?.last ?? now);
    }
  }

  /**
   * The look at the store each pass of the clock takes. While another
   * session is at the pool, or was a moment ago, that is every pass; alone,
   * it is one pass in a few, the store being read by every session there is.
   * @return Whether the pool was taken up afresh.
   */
  async look(now: number): Promise<boolean> {
    const isAlone = now - this.companyAt >= JOIN_WITHIN * 1000;
    if (this.hasRead && isAlone && ++this.unlooked < LOOK_ALONE_EVERY) {
      return false;
    }
    return this.sync(now);
  }

  /**
   * Takes up the pool as another session left it, if one has saved since
   * this one last looked: every session plays the one pool.
   * @return Whether the pool was taken up afresh.
   */
  async sync(now: number): Promise<boolean> {
    this.unlooked = 0;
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
    this.meet(save, now);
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
    // whatever this session paid for time away is gone with its own pool:
    // the session whose save was kept has paid for it, and tells of it
    this.backUnkept = [];
    this.session.share(state, save.passing);
    this.stirAgain();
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
    const told = this.comeBack(away);
    this.keepTime(now);
    return told;
  }

  /**
   * Pays for `seconds` in which nobody sat at the pool.
   * @return What to say of them; nothing for an absence that paid nothing.
   */
  private comeBack(seconds: number): Notice[] {
    const back = presentTimeAway(this.t, this.session.welcomeBack(seconds));
    return back ? [{text: back.lines.join(' ')}] : [];
  }

  /** Holds what is to be said of time away until a save has kept it. */
  private owe(notices: Notice[]): void {
    this.backUnkept.push(...notices);
    // and has it saved at once, for the other sessions not to pay it too
    this.hasNews ||= notices.length > 0;
  }

  /**
   * @return What to say of the time away, once: only when a save of this
   *     session has kept what was paid for it. Where another session's save
   *     came first, that session tells of it and this one has nothing to say.
   */
  takeReturn(): Notice[] {
    const told = this.backKept;
    this.backKept = [];
    return told;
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
      this.unkept = 0;
      this.backKept.push(...this.backUnkept);
      this.backUnkept = [];
    } else {
      // most likely another session saved first: it is looked out for
      this.companyAt = now;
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
    // the pool's time passes up to this moment first: the save is stamped
    // with it, and another session counts on from that stamp
    this.untold.push(...this.pass(now));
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
        this.untold.push(...this.pass(now));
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
    // the pool is put back as it stood: nobody was away from it meanwhile,
    // and no high water since it was kept is counted to it
    standAt(state, now);
    this.remember('restore', now);
    return this.adopt(state, backup.save.lang, now);
  }

  /**
   * Hears of work Claude did. Nothing is done to the pool here, so that the
   * work is never kept waiting: `stir` gives it to the water later.
   */
  hear(work: keyof typeof STIRS): void {
    this.heard = Math.min(MOST_HEARD, this.heard + STIRS[work]);
  }

  /**
   * Stirs the water by the work heard of since the last call. What the
   * water took is news, so that it is saved for the other sessions.
   */
  stir(): void {
    const counted = this.session.stir(this.heard);
    this.heard = 0;
    this.unkept += counted;
    this.hasNews ||= counted > 0;
  }

  /**
   * Stirs over again on a pool just taken up from another session, where
   * the stirring had not been saved before theirs was: once, not twice.
   */
  private stirAgain(): void {
    if (this.unkept > 0) {
      this.unkept = this.session.stir(this.unkept);
      this.hasNews ||= this.unkept > 0;
    }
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
    const told = this.untold;
    this.untold = [];
    told.push(...this.pass(now));
    return told;
  }

  /**
   * Lets the pool's time pass up to `now`.
   * @return What to say of what came of it.
   */
  private pass(now: number): Notice[] {
    const seconds = Math.max(0, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (seconds >= AWAY_AFTER) {
      // nobody sat here all that while, this session's own clock included.
      // Had another session played on, `sync` would have taken its pool up
      // and counted from its save instead
      this.owe(this.comeBack(seconds));
      this.keepTime(now);
      return [];
    }
    const notices: Notice[] = [];
    for (const event of this.session.advance(seconds)) {
      this.hasNews ||= NEWS.has(event.type);
      const text = this.describe(event);
      if (text) {
        notices.push({text});
      }
    }
    this.keepTime(now);
    return notices;
  }

  private describe(event: GameEvent): string {
    const t = this.t;
    switch (event.type) {
      case 'eggLaid':
        return t('toastEgg');
      case 'residentReady': {
        const resident = this.resident(event.uid);
        return resident ? readyNews(t, resident) : '';
      }
      case 'residentMolted': {
        const resident = this.resident(event.uid);
        return resident
          ? moltNews(t, resident, event.from ?? '', event.to ?? '')
          : '';
      }
      case 'slotOpened':
        return t('toastSlot');
      case 'residentAsleep': {
        const resident = this.resident(event.uid);
        return resident ? asleepNews(t, resident) : '';
      }
      case 'bloom':
        return t('toastBloom');
      case 'peak':
        // the tide has just come in: what the shore makes is at its best
        return t(
          sim.habOf(this.state) === 'reef' ? 'toastReef' : 'toastHigh',
          sim.rates(this.state).tideMult,
        );
      case 'visitorArrived':
        return t('hintGuest');
      case 'achievement': {
        const deed = event.achievement!;
        return t('toastAch', t('ach_' + deed.kind, sim.fmt(deed.n)));
      }
      case 'habitatOpened':
        return t('habBody', this.state.pearls).split('\n')[0] ?? '';
      case 'note':
        // a note is named by its text
        return event.id ? t(event.id) : '';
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

  /** @return The resident of that uid, as the save holds it. */
  private resident(uid: string | undefined): Resident | null {
    return this.session.resident(uid ?? '') as Resident | null;
  }

  /** Where a resident is in the pane's picture now. */
  private residentSpot(uid: string): Spot {
    const resident = this.resident(uid);
    const spots = this.spots();
    return resident
      ? spots.resident(resident, this.doneAt / 1000)
      : spots.water(0.5, 0.8);
  }

  /** Shows this resident on the residents' page. */
  pickResident(uid: string): void {
    this.nestPick = uid;
    this.releasing = '';
  }

  petResident(uid: string): void {
    if (this.session.petResident(uid)) {
      const {q, ...above} = this.spots().heart(this.residentSpot(uid));
      this.mark('heart', above, {q});
    }
  }

  feedResident(uid: string): void {
    const id = this.session.feedResident(uid);
    const resident = this.resident(uid);
    if (id === null || !resident) {
      return;
    }
    this.answer(this.residentSpot(uid), '+1');
    this.word = fedNews(this.t, resident, id);
  }

  /** Hatches or molts a resident, if it is still the form `from` and ready. */
  moltResident(uid: string, from: string): void {
    const molted = this.session.moltResident(uid, from);
    if (!molted) {
      return;
    }
    const spot = this.residentSpot(uid);
    this.mark('ripple', spot);
    const {q, ...above} = this.spots().heart(spot);
    this.mark('heart', above, {q});
    const resident = this.resident(uid);
    this.word = resident
      ? moltNews(this.t, resident, molted.from, molted.to)
      : '';
  }

  setResidentDiet(uid: string, diet: string): void {
    this.session.setResidentDiet(uid, diet);
  }

  setResidentPortion(uid: string, portion: string): void {
    this.session.setResidentPortion(uid, portion);
  }

  setAutoMolt(on: boolean): void {
    this.session.setAutoMolt(on);
  }

  /** Gives a resident the name `name`: the one wanted, not the one after. */
  renameResident(uid: string, name: number | string): void {
    this.session.renameResident(uid, name);
  }

  /** Asks whether to return this resident to the sea; '' asks nothing. */
  askRelease(uid: string): void {
    this.releasing = uid;
  }

  releaseResident(uid: string, form: string): void {
    const resident = this.resident(uid);
    this.releasing = '';
    if (resident && this.session.releaseResident(uid, form)) {
      this.word = this.t('toastRelease', residentName(this.t, resident.name));
    }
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

  tend(): void {
    this.session.tend(BUY_MODES[this.mode] ?? 1);
  }

  /** Does what the next step advises, for as long as it advises buying. */
  follow(): void {
    this.word = presentFollowed(this.session.follow(), this.t);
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
    this.session.goTo(habitat, now);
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
   * The pool as the pane shows it, moving on from `now`: two pictures, the
   * second lying over the first, either of which may be missing. A pool
   * that has come to look different is painted into whichever place is free
   * while the picture before it stays where it was, and that one is taken
   * away only once the new one has had time to load: a frame is blank while
   * it loads, and shown alone it would blink at every purchase.
   */
  panePictures(now: number): readonly [Shown | null, Shown | null] {
    // its name is read out in the player's language, so that is its look too
    const key = this.language + pictureKey(this.session, false);
    const other = this.newest === 0 ? 1 : 0;
    // asked after a long while, the pane was shut meanwhile: no picture of
    // the pool is on show, so there is none to hand over from
    if (Math.abs(now - this.askedAt) > UNSEEN_MS) {
      this.shown = [null, null];
    }
    this.askedAt = now;
    const current = this.shown[this.newest];
    if (current === null) {
      this.shown[this.newest] = this.paint(key, now);
      return this.shown;
    }
    if (this.shown[other] !== null) {
      // while one is handed over to the other, a newer look waits its turn
      if (Math.abs(now - current.since) < HANDOVER_MS) {
        return this.shown;
      }
      this.shown[other] = null;
    }
    if (current.key !== key) {
      this.shown[other] = this.paint(key, now);
      this.newest = other;
    }

    return this.shown;
  }

  private paint(key: string, now: number): Shown {
    const source: string = poolPicture(this.session, {
      ...PANE_PICTURE,
      time: now / 1000,
      ahead: this.aheadAt(now),
    });

    return {key, source, alt: this.t('title'), since: now};
  }

  /**
   * The pool as it lies behind the conversation at `now`: one still picture
   * for each moment a backdrop is drawn, so that drawn ten times a second it
   * moves. Its painter is handed the time wrapped (`pictureTime`), as the
   * stage's is, whose cover shows this picture: once in that span its
   * scenery skips, where the pane's, handed the whole time, does not.
   */
  backdropPicture(now: number): string {
    const at = Math.floor(now / BACKDROP_FRAME_MS) * BACKDROP_FRAME_MS;
    const kept = this.backdrop;
    if (kept !== null && kept.at === at) {
      return kept.source;
    }
    const source: string = poolPicture(this.session, {
      ...BACKDROP_PICTURE,
      time: pictureTime(at),
      ahead: this.aheadAt(at),
    });
    this.backdrop = {at, source};
    return source;
  }

  /**
   * How many seconds on from the pool's own moment `at` is: the pool's
   * time passes once a second, and a picture painted between two passes, or
   * for a moment to come, shows a resident's meal as far along as it is
   * then (meal.js).
   */
  private aheadAt(at: number): number {
    const ahead = (at - (this.state.wall ?? at)) / 1000;
    return Math.min(Math.max(ahead, 0), MOST_AHEAD_S);
  }

  /**
   * The clock the stage plays the pool by at `now`, in seconds: the
   * player's own, the moment as their clock has it, not wrapped to a day.
   * The stage's shader runs on from the moment its picture says, and this
   * is what it is held against: the two come apart only where the machine's
   * clock is set or its zone changes.
   */
  private poolClock(now: number): number {
    return now / 1000 + this.zoneAt(now) * 60;
  }

  /**
   * The stage's picture at `now`: the pool with every creature left out,
   * carried in a den at its foot for the GPU to draw where it is at each
   * frame (stage.js), and without its light, its tide or its drifting
   * scenery, which the GPU draws from the day and the tide. The same picture
   * as long as its creatures look the same: it is painted anew for them,
   * for a clock that has come apart from the GPU's, and once in a long
   * while. A picture
   * that starts a shader (the first, one come back to after a while unasked,
   * one whose creatures cover more than the shader playing declares) lies
   * under a cover, and is handed with the cover taken off, otherwise the
   * same, once `STAGE_COVER_S` have gone by since it was painted; any
   * other has none. A picture says the moment its shader starts over on
   * it: under a cover the one the cover comes off at, else a moment on
   * from the paint (`STAGE_AHEAD_MS`).
   */
  stagePicture(now: number): string {
    const sinceAsked = now - this.stageAskedAt;
    const awayMs = this.stageAwayMs();
    const isBack = sinceAsked > awayMs;
    if (sinceAsked >= 0 && sinceAsked <= this.stageSteadyMs()) {
      this.isStageSteady = true;
    }
    if (sinceAsked > 0 && !isBack) {
      // a gap the app kept while the stage showed
      this.stageUsualGap =
        this.stageUsualGap === null
          ? sinceAsked
          : this.stageUsualGap * (1 - STAGE_GAP_WEIGHT) +
            sinceAsked * STAGE_GAP_WEIGHT;
    }
    this.stageAskedAt = now;
    const kept = this.stage;
    const before = kept?.source;
    const source = this.stagePictureOf(now, sinceAsked, isBack, awayMs);
    if (source !== before) {
      // a new picture, or the same without its cover: the app has work to
      // do before it asks again
      this.isStageSteady = false;
    }
    return source;
  }

  /**
   * @return How long the stage may go unasked before it counts as away,
   *     in milliseconds.
   */
  private stageAwayMs(): number {
    return this.isStageSteady ? this.stageSteadyMs() : STAGE_SETTLING_MS;
  }

  /**
   * @return How long a stage whose asks come steadily may go unasked
   *     before it counts as away, in milliseconds.
   */
  private stageSteadyMs(): number {
    return Math.min(
      STAGE_SETTLING_MS,
      Math.max(STAGE_AWAY_MS, STAGE_AWAY_GAPS * (this.stageUsualGap ?? 0)),
    );
  }

  /** The picture `stagePicture` hands, worked out. */
  private stagePictureOf(
    now: number,
    sinceAsked: number,
    isBack: boolean,
    awayMs: number,
  ): string {
    const kept = this.stage;
    if (kept === null || isBack) {
      // a start: the pool's time passes up to this moment first, as at a
      // pass of the clock. After a long while with no pass (the machine
      // asleep) the pool is not where its clock run on by the wall's would
      // have it, and a picture painted before the pass that finds that out
      // would be followed by another
      this.untold.push(...this.pass(now));
    }
    // the pool's rates are worked out once for both: the stage is asked
    // ten times a second
    const rates = sim.rates(this.state);
    const cast = castKey(this.session, rates);
    const wants: string = wantsIn(this.session, kept?.wants ?? '', rates);
    const clock = this.poolClock(now);
    let isAdrift = false;
    if (kept !== null) {
      // its shader has shown the player's clock run on from the paint for as
      // long as it has been asked for: started over as the cover went, it
      // counts from the moment the picture says, which is that one. A gap
      // longer than a stage may go unasked is time its shader did not
      // play, and counts for no more than that (`stageScene` forgets the
      // picture there, and this count with it)
      kept.played += Math.min(Math.max(sinceAsked, 0), awayMs);
      // a clock set back counts from where it now is
      kept.since = Math.min(kept.since, now);
      if (now - kept.since >= STAGE_COVER_S * 1000) {
        // the cover's time is over: the same picture without it (one with
        // none is as it was). The shader starts over on it, at the moment
        // its dots say
        kept.source = uncovered(kept.source);
      }
      this.stageDriftAt = Math.min(this.stageDriftAt, now);
      const drift = Math.abs(clock - kept.clock - kept.played / 1000);
      isAdrift =
        drift > STAGE_DRIFT_S &&
        now - this.stageDriftAt >= STAGE_DRIFT_FEWEST_MS;
    }
    if (this.stageWaiting !== null && now < this.stageWaiting.since) {
      this.stageWaiting.since = now;
    }
    const isChanged =
      kept !== null && (kept.cast !== cast || kept.wants !== wants);
    if (kept !== null && !(isBack && isChanged)) {
      const isDue = now - kept.since >= STAGE_LONGEST_MS;
      if (!isChanged) {
        this.stageWaiting = null;
        if (!isDue && !isAdrift) {
          return kept.source;
        }
      } else {
        const look = cast + '|' + wants;
        // a want's bubble alone is not worth a pause so soon, and a meal
        // alone still less
        let settle = STAGE_SETTLE_MS;
        if (kept.cast === cast) {
          settle = STAGE_WANTS_MS;
        } else if (kept.wants === wants && isThinned(kept.cast, cast)) {
          settle = STAGE_FEWER_MS;
        }
        const waiting = this.stageWaiting;
        if (waiting === null || waiting.look !== look) {
          // one meal after another is waited for from the first
          const isOn =
            waiting !== null &&
            settle === STAGE_FEWER_MS &&
            waiting.settle === STAGE_FEWER_MS;
          this.stageWaiting = {
            look,
            since: isOn ? waiting.since : now,
            settle,
          };
        }
      }
      if (
        (this.stageWaiting !== null &&
          now - this.stageWaiting.since < this.stageWaiting.settle) ||
        now - kept.since < STAGE_FEWEST_MS
      ) {
        return kept.source;
      }
    }
    if (kept !== null && !isChanged && isAdrift) {
      this.stageDriftAt = now;
    }
    const staged = {cover: COVERS[0] ?? 2};
    // the moment a picture says is the one its shader starts over at:
    // where the cover is taken off, or, for a bare one, the moment allowed
    // for the swap after it is handed (not measured)
    const paint = (isCovered: boolean): string => {
      const ahead = isCovered ? STAGE_COVER_S * 1000 : STAGE_AHEAD_MS;
      return poolPicture(this.session, {
        ...STAGE_PICTURE,
        time: pictureTime(now + ahead),
        at: now + ahead,
        ahead: this.aheadAt(now + ahead),
        zone: this.zoneAt(now),
        wants: wants === '' ? null : wants,
        staged,
        covered: isCovered ? STAGE_COVERED : undefined,
      });
    };
    const isStart = kept === null || isBack || this.stagePlays === null;
    let source = paint(isStart);
    if (isStart || staged.cover > (this.stagePlays ?? 0)) {
      if (!isStart) {
        // its creatures have come to cover more than the shader playing
        // declares: another file plays it, which starts as the first did
        source = paint(true);
      }
      this.stagePlays = staged.cover;
    }
    this.stage = {
      cast,
      wants,
      source,
      since: now,
      cover: staged.cover,
      clock,
      played: 0,
    };
    this.stageWaiting = null;
    return source;
  }

  /**
   * What the stage shows at `now`: its one picture (`stagePicture`), which
   * where it starts, and again when it is come back to, lies for a couple
   * of seconds under its own cover, the pool with its creatures in it, and
   * goes on as the same picture after, handed without the cover once its
   * time is over (`STAGE_COVER_S`), where its shader starts over on it.
   * One come back to (unasked for longer than `STAGE_AWAY_MS`) is painted
   * anew whether or not its creatures have changed, and its cover's time
   * counts from then: also where the cover it had was still on.
   * And the cover the shader is to declare for its creatures, which says
   * which file plays it: the one its first picture needs, which plays on
   * until a picture needs more; that one starts another, under a cover as
   * the first. And whether the pool is in bloom, which no picture of the
   * stage's shows: its shader is told.
   */
  stageScene(now: number): {
    source: string;
    cover: number;
    isBlooming: boolean;
  } {
    const isBlooming = this.session.state.bloom >= 1;
    if (now - this.stageAskedAt > this.stageAwayMs()) {
      // the app has started its GPU over: the stage starts from the pool
      // as it is now, under a cover whose time starts now
      this.leaveStage();
    }
    const source = this.stagePicture(now);
    const cover = this.stagePlays ?? COVERS[COVERS.length - 1] ?? 2;
    return {source, cover, isBlooming};
  }

  /**
   * Forgets the stage's picture: the next time the stage shows, it starts
   * from the pool as it is then.
   */
  leaveStage(): void {
    this.stage = null;
    this.stageWaiting = null;
    this.stagePlays = null;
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

  /** A resident's portrait, awake or asleep. */
  residentIcon(form: string, isAsleep: boolean): string {
    const key = `r-${form}-${isAsleep}`;
    const kept = this.icons.get(key);
    if (kept !== undefined) {
      return kept;
    }
    const made: string = residentIcon(form, PORTRAIT_SIZE * 2, isAsleep);
    this.icons.set(key, made);
    return made;
  }
}
