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
  minutesText,
} from '../../presenter/translator.js';
import {
  creatureIcon,
  effectSeconds,
  effectsPicture,
  paneKey,
  poolPicture,
  castKey,
  isThinned,
  wantsIn,
  residentIcon,
  spotsIn,
  uncovered,
} from './pool_picture.js';
import {COVERS, TM_SPAN, wrap} from './stage.js';
import {
  BACKDROP_PICTURE,
  PANE_PICTURE,
  STAGE_AHEAD_MS,
  STAGE_COVER,
  STAGE_COVER_S,
  STAGE_PICTURE,
} from './picture_options.js';

type Save = {
  st: {last?: number} | null;
  lang: string;
  by?: string;
  passing?: object;
};

export type SaveStore = {
  read(): Promise<{save: unknown; version: number}>;
  write(
    save: unknown,
    version: number,
  ): Promise<{isKept: boolean; version: number}>;
};

const JOIN_WITHIN_S = 60;

const AWAY_AFTER_S = 60;

const LOOK_ALONE_EVERY = 2;

const PLAY_TRIES = 4;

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

const zoneOfMachine = (ms: number): number => -new Date(ms).getTimezoneOffset();

export const STIRS: Readonly<Record<'tool' | 'turn', number>> = {
  tool: 1,
  turn: 3,
};

const MOST_STIRS_HEARD = 1000;

export type Backup = {at: number; why: string; save: Save};

const BACKUP_LOOK_MS = 5 * 60 * 1000;

function newSitting(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function stampOf(save: Save | null): string {
  return save ? `${save.by}:${save.st?.last}` : '';
}

export type Notice = {text: string};

type Translate = (key: string, ...values: unknown[]) => string;

export const BACKDROP_FRAME_MS = 100;

const STAGE_SETTLE_MS = 1500;
const STAGE_WANTS_MS = 10000;
const STAGE_FEWER_MS = 5 * 60 * 1000;
const STAGE_FEWEST_MS = 5000;

const MOST_AHEAD_S = 10;

const STAGE_DRIFT_S = 8;
const STAGE_DRIFT_FEWEST_MS = 60 * 1000;

const STAGE_LONGEST_MS = 60 * 60 * 1000;

function pictureTime(ms: number): number {
  return wrap(ms, TM_SPAN * 1000) / 1000;
}

const LEAST_STAGE_AWAY_MS = 500;

const MOST_STAGE_AWAY_MS = 3000;

const DEFAULT_COVER = 2;

const LEAST_COVER: number = COVERS[0] ?? DEFAULT_COVER;

const FULLEST_COVER: number = COVERS[COVERS.length - 1] ?? DEFAULT_COVER;

const STAGE_AWAY_GAPS = 2.5;

const STAGE_GAP_MEAN_WEIGHT = 0.2;

function msPlayedOfGap(gapMs: number, awayMs: number): number {
  return Math.min(Math.max(gapMs, 0), awayMs);
}

function isCoverOver(kept: {since: number}, now: number): boolean {
  return now - kept.since >= STAGE_COVER_S * 1000;
}

type StageLook = {cast: string; wants: string};

type KeptStage = StageLook & {
  source: string;
  since: number;
  awakeMs: number | null;
  cover: number;
  clock: number;
  played: number;
};

type PaintedStage = {source: string; cover: number; awakeMs: number | null};

type StageAsk = {sinceAsked: number; isBack: boolean; awayMs: number};

function settleMsFor(change: {from: StageLook; to: StageLook}): number {
  const {from, to} = change;
  if (from.cast === to.cast) {
    return STAGE_WANTS_MS;
  }
  if (from.wants === to.wants && isThinned(from.cast, to.cast)) {
    return STAGE_FEWER_MS;
  }
  return STAGE_SETTLE_MS;
}

function isNobodyAtPool(seconds: number): boolean {
  return seconds >= AWAY_AFTER_S;
}

type Span = {from: number; width: number};

function pointIn(span: Span, chance: number): number {
  return span.from + chance * span.width;
}

const ORNAMENT_SPAN: Readonly<{x: Span; y: Span}> = {
  x: {from: 0.08, width: 0.84},
  y: {from: 0.15, width: 0.75},
};

const RELEASE_SPOT: Readonly<{x: Span; y: number}> = {
  x: {from: 0.3, width: 0.4},
  y: 0.9,
};

const TAP_SPAN: Readonly<{x: Span; y: Span}> = {
  x: {from: 0.3, width: 0.4},
  y: {from: 0.2, width: 0.5},
};

const TOAST_LINES = {habBody: 1, dailyBody: 2, springBody: 2} as const;

function toastOf(text: string, lines: number): string {
  return text.split('\n').slice(0, lines).join(' ');
}

type Effect = {
  kind: 'float' | 'heart' | 'ripple';
  x: number;
  y: number;
  born: number;
  text?: string;
  isBig?: boolean;
  q?: number;
};

type Spot = {x: number; y: number};

function jsonCopyOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

const EFFECTS_KEPT = 24;

export const PORTRAIT_SIZE = 40;

export type Shown = {key: string; source: string; alt: string; since: number};

const HANDOVER_MS = 1500;

const UNSEEN_MS = 5000;

export const BUY_MODES: Readonly<Record<string, number>> = {
  '1': 1,
  '10': 10,
  max: Infinity,
};

export type Tab = 'shop' | 'nest' | 'pearls' | 'decor' | 'deeds' | 'save';

type Resident = {uid: string; form: string; name: number | string};

type GameEvent = {
  type: string;
  id?: string;
  uid?: string;
  from?: string;
  to?: string;
  achievement?: {kind: string; n: number};
};

export class Game {
  session = new Session(sim.newState(Date.now()));
  language = 'en';
  mode = '1';
  tab: Tab = 'shop';
  word = '';
  nestPick = '';
  releasing = '';
  readonly t: Translate = makeTranslator(() => this.language);
  private lastTick = Date.now();
  private readonly sitting = newSitting();
  private version = 0;
  private taken = '';
  private hasRead = false;
  private companyAtMs = -Infinity;
  private unlooked = 0;
  private hasNews = false;
  private heard = 0;
  private unkept = 0;
  private backUnkept: Notice[] = [];
  private untold: Notice[] = [];
  private backKept: Notice[] = [];
  private backdrop: {at: number; source: string} | null = null;
  private stage: KeptStage | null = null;
  private stageWaiting: {look: string; since: number; settle: number} | null =
    null;
  private stageDriftAt = -Infinity;
  private stageAskedAtMs = -Infinity;
  private isStageSteady = false;
  private stageUsualGap: number | null = null;
  private playingShaderCover: number | null = null;
  private shown: [Shown | null, Shown | null] = [null, null];
  private newest: 0 | 1 = 0;
  private lastAskedAtMs = 0;
  private icons = new Map<string, string>();

  private before: Backup | null = null;
  private effects: Effect[] = [];
  private doneAt = Date.now();
  private lastBackupLook = 0;
  private listed: number[] = [];

  constructor(
    private readonly store: SaveStore,
    private readonly behind: SaveStore,
    private readonly zoneAt: (ms: number) => number = zoneOfMachine,
  ) {
    this.keepTime(this.lastTick);
  }

  private keepTime(now: number): void {
    this.session.keepTime(now, this.zoneAt(now));
  }

  get state() {
    return this.session.state;
  }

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
    if (save?.by && save.passing && secondsAway(state, now) < JOIN_WITHIN_S) {
      this.sitDownBeside(state, save, now);
      return this.tick(now);
    }
    this.backUnkept = [];
    this.owe(this.adopt(state, save?.lang, now));
    return [];
  }

  private meet(save: Save | null, now: number): void {
    if (save?.by && save.by !== this.sitting) {
      this.companyAtMs = Math.max(this.companyAtMs, save.st?.last ?? now);
    }
  }

  private sitDownBeside(state: object, save: Save, now: number): void {
    this.backUnkept = [];
    this.session.share(state, save.passing);
    this.stirAgain();
    this.setLanguage(save.lang);
    this.lastTick = Math.min(now, save.st?.last ?? now);
  }

  async look(now: number): Promise<boolean> {
    const isAlone = now - this.companyAtMs >= JOIN_WITHIN_S * 1000;
    if (this.hasRead && isAlone && ++this.unlooked < LOOK_ALONE_EVERY) {
      return false;
    }
    return this.sync(now);
  }

  async sync(now: number): Promise<boolean> {
    this.unlooked = 0;
    if (!this.hasRead) {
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
      return false;
    }
    const save = kept.save as Save | null;
    this.version = kept.version;
    this.meet(save, now);
    const stamp = stampOf(save);
    if (!save?.by || save.by === this.sitting || stamp === this.taken) {
      return false;
    }
    const state = restoreState(save.st, now);
    if (!state) {
      return false;
    }
    this.taken = stamp;
    this.sitDownBeside(state, save, now);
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

  private comeBack(seconds: number): Notice[] {
    const back = presentTimeAway(this.t, this.session.welcomeBack(seconds));
    return back ? [{text: back.lines.join(' ')}] : [];
  }

  private owe(notices: Notice[]): void {
    this.backUnkept.push(...notices);
    this.hasNews ||= notices.length > 0;
  }

  takeReturn(): Notice[] {
    const told = this.backKept;
    this.backKept = [];
    return told;
  }

  async save(now: number): Promise<boolean> {
    if (!this.hasRead) {
      return false;
    }
    this.state.last = now;
    const written = await this.store.write(this.snapshot(), this.version);
    if (written.isKept) {
      this.version = written.version;
      this.unkept = 0;
      this.backKept.push(...this.backUnkept);
      this.backUnkept = [];
    } else {
      this.companyAtMs = now;
    }
    return written.isKept;
  }

  async play(change: () => void, now: number): Promise<boolean> {
    await this.sync(now);
    this.untold.push(...this.pass(now));
    this.before = null;
    this.doneAt = now;
    const answered = new Set(this.effects);
    change();
    for (let tries = 0; tries < PLAY_TRIES; tries++) {
      if (await this.save(now).catch(() => false)) {
        await this.keepBefore();
        return true;
      }
      if (await this.sync(now)) {
        this.effects = this.effects.filter(effect => answered.has(effect));
        this.untold.push(...this.pass(now));
        change();
      }
    }
    this.before = null;
    this.effects = this.effects.filter(effect => answered.has(effect));
    this.hasRead = false;
    await this.sync(now);
    return false;
  }

  private remember(why: string, now: number): void {
    const save = {st: this.state, lang: this.language};
    this.before = {at: now, why, save: jsonCopyOf(save)};
  }

  private async keepBefore(): Promise<void> {
    const backup = this.before;
    this.before = null;
    if (backup) {
      await this.keep(backup);
    }
  }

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
      } catch {}
      if (backup.why === HOURLY) {
        return;
      }
    }
  }

  async backUpIfDue(now: number): Promise<void> {
    if (!this.hasRead || now - this.lastBackupLook < BACKUP_LOOK_MS) {
      return;
    }
    this.lastBackupLook = now;
    const save = {st: this.state, lang: this.language};
    const backup = {at: now, why: HOURLY, save: jsonCopyOf(save)};
    await this.keep(backup, kept => isHourlyDue(kept, now));
  }

  async backups(): Promise<Backup[] | null> {
    try {
      return backupsOf((await this.behind.read()).save) as Backup[];
    } catch {
      return null;
    }
  }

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

  listBackups(backups: readonly Backup[], now: number): string[] {
    const t = this.t;
    this.listed = backups.map(backup => backup.at);
    return backups.map((backup, i) => {
      const minutes = Math.max(0, Math.floor((now - backup.at) / 60000));
      const span = minutesText(t, minutes);
      const state = restoreState(backup.save.st, now);
      const pool = state
        ? `${sim.fmt(state.n)} · ${t('backupLives', sim.total(state))}`
        : '?';
      const why = t('backup_' + backup.why);
      return `${i + 1}. ${t('backupAgo', span)} · ${why} · ${pool}`;
    });
  }

  restore(backup: Backup, now: number): Notice[] | null {
    const state = restoreState(backup.save.st, now);
    if (!state) {
      return null;
    }
    standAt(state, now);
    this.remember('restore', now);
    return this.adopt(state, backup.save.lang, now);
  }

  hear(work: keyof typeof STIRS): void {
    this.heard = Math.min(MOST_STIRS_HEARD, this.heard + STIRS[work]);
  }

  stir(): void {
    const counted = this.session.stir(this.heard);
    this.heard = 0;
    this.unkept += counted;
    this.hasNews ||= counted > 0;
  }

  private stirAgain(): void {
    if (this.unkept > 0) {
      this.unkept = this.session.stir(this.unkept);
      this.hasNews ||= this.unkept > 0;
    }
  }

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

  exportSave(now: number): string {
    this.state.last = now;
    return encodeSave({st: this.state, lang: this.language});
  }

  importSave(text: string, now: number): Notice[] | null {
    const save = decodeSave(text) as Save | null;
    const state = restoreState(save?.st, now);
    if (!state) {
      return null;
    }
    this.remember('load', now);
    return this.adopt(state, save?.lang, now);
  }

  tick(now: number): Notice[] {
    const told = this.untold;
    this.untold = [];
    told.push(...this.pass(now));
    return told;
  }

  private pass(now: number): Notice[] {
    const seconds = Math.max(0, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (isNobodyAtPool(seconds)) {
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
        return toastOf(t('habBody', this.state.pearls), TOAST_LINES.habBody);
      case 'note':
        return event.id ? t(event.id) : '';
      default:
        return '';
    }
  }

  claimDaily(date: Date): Notice[] {
    const gift = this.session.claimDaily(date);
    if (!gift) {
      return [];
    }
    const text = this.t('dailyBody', gift.streak, gift.shells);
    return [{text: toastOf(text, TOAST_LINES.dailyBody)}];
  }

  private resident(uid: string | undefined): Resident | null {
    return this.session.resident(uid ?? '') as Resident | null;
  }

  private residentSpot(uid: string): Spot {
    const resident = this.resident(uid);
    const spots = this.spots();
    return resident
      ? spots.resident(resident, this.doneAt / 1000)
      : spots.water(0.5, 0.8);
  }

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

  renameResident(uid: string, name: number | string): void {
    this.session.renameResident(uid, name);
  }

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
    const spot = this.spots().water(
      pointIn(RELEASE_SPOT.x, Math.random()),
      RELEASE_SPOT.y,
    );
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
      pointIn(TAP_SPAN.x, Math.random()),
      pointIn(TAP_SPAN.y, Math.random()),
    );
    this.answer(spot, this.word);
  }

  private spots(): ReturnType<typeof spotsIn> {
    return spotsIn(this.session, PANE_PICTURE);
  }

  private mark(kind: Effect['kind'], spot: Spot, more: object = {}): void {
    this.effects.push({kind, ...spot, born: this.doneAt / 1000, ...more});
    if (this.effects.length > EFFECTS_KEPT) {
      this.effects.splice(0, this.effects.length - EFFECTS_KEPT);
    }
  }

  private answer(spot: Spot, text: string, isBig = false): void {
    this.mark('ripple', spot);
    this.mark('float', spot, {text, isBig});
  }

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
      this.word = toastOf(
        this.t('springBody', gain, sim.shellRoom(this.state)),
        TOAST_LINES.springBody,
      );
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

  decorate(id: string): void {
    const at = sim.decorate(this.state, id);
    if (at < 0) {
      return;
    }
    const piece = this.state.decor[at];
    piece.x = pointIn(ORNAMENT_SPAN.x, Math.random());
    piece.y = pointIn(ORNAMENT_SPAN.y, Math.random());
    this.word = this.t('d_' + id);
  }

  putAway(id: string): void {
    sim.undecorate(this.state, id);
  }

  toggleLanguage(): void {
    this.language = this.language === 'zh' ? 'en' : 'zh';
  }

  panePictures(now: number): readonly [Shown | null, Shown | null] {
    const key = this.language + '|' + paneKey(this.session);
    const other = this.newest === 0 ? 1 : 0;
    if (Math.abs(now - this.lastAskedAtMs) > UNSEEN_MS) {
      this.shown = [null, null];
    }
    this.lastAskedAtMs = now;
    const current = this.shown[this.newest];
    if (current === null) {
      this.shown[this.newest] = this.paint(key, now);
      return this.shown;
    }
    if (this.shown[other] !== null) {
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

  private aheadAt(at: number): number {
    const ahead = (at - (this.state.wall ?? at)) / 1000;
    return Math.min(Math.max(ahead, 0), MOST_AHEAD_S);
  }

  private poolClock(now: number): number {
    return now / 1000 + this.zoneAt(now) * 60;
  }

  stagePicture(now: number): string {
    const ask = this.noteStageAsk(now);
    const before = this.stage?.source;
    const source = this.stagePictureOf(now, ask);
    if (source !== before) {
      this.distrustAskGapsAfterNewPicture();
    }
    return source;
  }

  private distrustAskGapsAfterNewPicture(): void {
    this.isStageSteady = false;
  }

  private noteStageAsk(now: number): StageAsk {
    const ask = {
      sinceAsked: now - this.stageAskedAtMs,
      isBack: this.isStageComeBackTo(now),
      awayMs: this.stageAwayMs(),
    };
    if (ask.sinceAsked >= 0 && ask.sinceAsked <= this.stageSteadyMs()) {
      this.isStageSteady = true;
    }
    if (!ask.isBack) {
      this.updateUsualAskGap(ask.sinceAsked);
    }
    this.stageAskedAtMs = now;
    return ask;
  }

  private isStageComeBackTo(now: number): boolean {
    return now - this.stageAskedAtMs > this.stageAwayMs();
  }

  private updateUsualAskGap(sinceAsked: number): void {
    if (sinceAsked <= 0) {
      return;
    }
    this.stageUsualGap =
      this.stageUsualGap === null
        ? sinceAsked
        : this.stageUsualGap * (1 - STAGE_GAP_MEAN_WEIGHT) +
          sinceAsked * STAGE_GAP_MEAN_WEIGHT;
  }

  private stageAwayMs(): number {
    return this.isStageSteady ? this.stageSteadyMs() : MOST_STAGE_AWAY_MS;
  }

  private stageSteadyMs(): number {
    return Math.min(
      MOST_STAGE_AWAY_MS,
      Math.max(
        LEAST_STAGE_AWAY_MS,
        STAGE_AWAY_GAPS * (this.stageUsualGap ?? 0),
      ),
    );
  }

  private stagePictureOf(now: number, ask: StageAsk): string {
    const kept = this.stage;
    if (kept === null || ask.isBack) {
      this.passBeforeStart(now);
    }
    const rates = sim.rates(this.state);
    const cast = castKey(this.session, rates);
    const wants: string = wantsIn(this.session, kept?.wants ?? '', rates);
    const clock = this.poolClock(now);
    let isAdrift = false;
    if (kept !== null) {
      this.advanceKeptStage(kept, now, ask);
      isAdrift = this.isStageAdrift(kept, clock, now);
    }
    this.keepWaitingStartNoLaterThan(now);
    const isChanged =
      kept !== null && (kept.cast !== cast || kept.wants !== wants);
    const isChangeSeenOnComingBack = ask.isBack && isChanged;
    if (kept !== null && !isChangeSeenOnComingBack) {
      if (isChanged) {
        this.noteLookWaiting(kept, {cast, wants}, now);
      } else {
        this.stageWaiting = null;
      }
      if (this.isKeptUntilSettled(kept, now, isChanged, isAdrift)) {
        return kept.source;
      }
    }
    if (kept !== null && !isChanged && isAdrift) {
      this.stageDriftAt = now;
    }
    const isStart =
      kept === null || ask.isBack || this.playingShaderCover === null;
    let painted = isStart
      ? this.paintCoveredStage(now, wants, LEAST_COVER)
      : this.paintStageOnShow(now, wants, kept.awakeMs ?? 0);
    if (isStart || this.needsLargerShader(painted.cover)) {
      if (!isStart) {
        painted = this.paintCoveredStage(now, wants, painted.cover);
      }
      this.playingShaderCover = painted.cover;
    }
    this.stage = {
      cast,
      wants,
      source: painted.source,
      since: now,
      awakeMs: painted.awakeMs,
      cover: painted.cover,
      clock,
      played: 0,
    };
    this.stageWaiting = null;
    return painted.source;
  }

  private advanceKeptStage(kept: KeptStage, now: number, ask: StageAsk): void {
    const played = msPlayedOfGap(ask.sinceAsked, ask.awayMs);
    kept.played += played;
    kept.since = Math.min(kept.since, now);
    if (kept.awakeMs !== null) {
      kept.awakeMs += played;
    } else if (isCoverOver(kept, now)) {
      kept.source = uncovered(kept.source);
      kept.awakeMs = 0;
    }
    this.stageDriftAt = Math.min(this.stageDriftAt, now);
  }

  private isStageAdrift(kept: KeptStage, clock: number, now: number): boolean {
    const drift = Math.abs(clock - kept.clock - kept.played / 1000);
    return (
      drift > STAGE_DRIFT_S && now - this.stageDriftAt >= STAGE_DRIFT_FEWEST_MS
    );
  }

  private keepWaitingStartNoLaterThan(now: number): void {
    if (this.stageWaiting !== null && now < this.stageWaiting.since) {
      this.stageWaiting.since = now;
    }
  }

  private noteLookWaiting(kept: KeptStage, look: StageLook, now: number): void {
    const key = look.cast + '|' + look.wants;
    const settle = settleMsFor({from: kept, to: look});
    const waiting = this.stageWaiting;
    if (waiting !== null && waiting.look === key) {
      return;
    }
    const continuesThinningWait =
      waiting !== null &&
      settle === STAGE_FEWER_MS &&
      waiting.settle === STAGE_FEWER_MS;
    this.stageWaiting = {
      look: key,
      since: continuesThinningWait ? waiting.since : now,
      settle,
    };
  }

  private isKeptUntilSettled(
    kept: KeptStage,
    now: number,
    isChanged: boolean,
    isAdrift: boolean,
  ): boolean {
    const isDue = now - kept.since >= STAGE_LONGEST_MS;
    if (!isChanged && !isDue && !isAdrift) {
      return true;
    }
    const waiting = this.stageWaiting;
    return (
      (waiting !== null && now - waiting.since < waiting.settle) ||
      now - kept.since < STAGE_FEWEST_MS
    );
  }

  private paintCoveredStage(
    now: number,
    wants: string,
    coverSoFar: number,
  ): PaintedStage {
    const ahead = STAGE_COVER_S * 1000;
    const options = {covered: STAGE_COVER};
    const painted = this.paintStage(now, wants, ahead, coverSoFar, options);
    return {...painted, awakeMs: null};
  }

  private paintStageOnShow(
    now: number,
    wants: string,
    awakeMs: number,
  ): PaintedStage {
    const ahead = STAGE_AHEAD_MS;
    const options = {wokenFor: (awakeMs + ahead) / 1000};
    const painted = this.paintStage(now, wants, ahead, LEAST_COVER, options);
    return {...painted, awakeMs};
  }

  private paintStage(
    now: number,
    wants: string,
    ahead: number,
    coverSoFar: number,
    options: {covered: typeof STAGE_COVER} | {wokenFor: number},
  ): {source: string; cover: number} {
    const staged = {cover: coverSoFar};
    const source: string = poolPicture(this.session, {
      ...STAGE_PICTURE,
      time: pictureTime(now + ahead),
      at: now + ahead,
      ahead: this.aheadAt(now + ahead),
      zone: this.zoneAt(now),
      wants: wants === '' ? null : wants,
      staged,
      ...options,
    });
    return {source, cover: staged.cover};
  }

  private passBeforeStart(now: number): void {
    this.untold.push(...this.pass(now));
  }

  private needsLargerShader(cover: number): boolean {
    return cover > (this.playingShaderCover ?? 0);
  }

  stageScene(now: number): {
    source: string;
    cover: number;
    isBlooming: boolean;
  } {
    const isBlooming = this.session.state.bloom >= 1;
    if (this.isStageComeBackTo(now)) {
      this.leaveStage();
    }
    const source = this.stagePicture(now);
    const cover = this.playingShaderCover ?? FULLEST_COVER;
    return {source, cover, isBlooming};
  }

  leaveStage(): void {
    this.stage = null;
    this.stageWaiting = null;
    this.playingShaderCover = null;
  }

  icon(id: string): string {
    const kept = this.icons.get(id);
    if (kept !== undefined) {
      return kept;
    }
    const made: string = creatureIcon(id, PORTRAIT_SIZE);
    this.icons.set(id, made);
    return made;
  }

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
