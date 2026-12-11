import {atom, read, update} from 'claude-code';
import type {EngineInterface, Register} from 'claude-code';

import {
  BACKDROP_FRAME_MS,
  Game,
  type Notice,
} from '../src/adapter/claude/game.js';
import {
  BACKDROP_SCENE,
  BASE_LOOK,
  FULL_LOOK,
  UNPAINTABLE_WARNING,
} from '../src/adapter/claude/look.js';
import {renderPane} from '../src/adapter/claude/pane.js';
import {
  type Backdrop,
  isBackdrop,
  readBackdrop,
  writeBackdrop,
} from '../src/infrastructure/claude/store_backdrop.js';
import {countBackdrop} from '../src/infrastructure/claude/store_watch.js';
import {
  storeBackups,
  storeSave,
} from '../src/infrastructure/claude/store_save.js';

const PANE = 'tide-pool';
const COMMAND = 'tidepool';
const TICK_MS = 1000;
const SAVE_EVERY_TICKS = 15;
const BACKDROP_ALT =
  'Your tide pool: sand, rocks, weed, and everyone who lives there';
const COVER_MARK = 'id="pool-cover"';

const gameSecond = atom({plugin: 'little-tide-pool', key: 'beat'} as const, 0, {
  shape: 'beat-1',
});
const backdropFrame = atom(
  {plugin: 'little-tide-pool', key: 'frame'} as const,
  0,
  {
    shape: 'frame-1',
  },
);

let game: Game | undefined;
let ticks = 0;

let backdrop: Backdrop = 'smooth';

let turns: Promise<unknown> = Promise.resolve();

function inTurn<T>(turn: () => Promise<T>): Promise<T> {
  const taken = turns.then(turn, turn);
  turns = taken.catch(() => undefined);
  return taken;
}

function logBusyStore($: EngineInterface, error: unknown): void {
  $.ui.log(String(error), {to: 'debug'});
}

function isMainAnswer(e: {agentId?: string; reason: string}): boolean {
  return e.agentId === undefined && e.reason === 'answer';
}

function isPlainMessage(e: {command?: unknown}): boolean {
  return !e.command;
}

function watchName(surface: string, drawn: Backdrop, cover?: number): string {
  return cover === undefined
    ? surface + ' ' + drawn
    : surface + ' stage ' + cover;
}

function tell($: EngineInterface, notices: readonly Notice[]): void {
  for (const notice of notices) {
    $.ui.toast(notice.text);
  }
}

async function redraw($: EngineInterface, playing: Game): Promise<void> {
  await update($, gameSecond, count => count + 1);
}

async function passOfClock($: EngineInterface, playing: Game): Promise<void> {
  const at = Date.now();
  await playing.look(at);
  playing.stir();
  tell($, playing.tick(at));
  const isDue = ++ticks % SAVE_EVERY_TICKS === 0;
  if (playing.takeNews() || isDue) {
    await playing.save(at);
  }
  tell($, playing.takeReturn());
  await playing.backUpIfDue(at);
  await redraw($, playing);
}

async function start($: EngineInterface): Promise<Game> {
  const playing = new Game(storeSave($), storeBackups($));
  const now = Date.now();
  try {
    tell($, await playing.load(now));
  } catch (error) {
    logBusyStore($, error);
  }
  tell($, playing.claimDaily(new Date(now)));
  await playing.save(now).catch(error => logBusyStore($, error));
  tell($, playing.takeReturn());
  let isDrawing = false;
  $.clock.every(BACKDROP_FRAME_MS, () => {
    if (isDrawing) {
      return;
    }
    isDrawing = true;
    void update($, backdropFrame, count => count + 1)
      .catch(error => logBusyStore($, error))
      .finally(() => {
        isDrawing = false;
      });
  });
  let isWaiting = false;
  $.clock.every(TICK_MS, () => {
    if (isWaiting) {
      return;
    }
    isWaiting = true;
    void inTurn(() => passOfClock($, playing))
      .catch(error => logBusyStore($, error))
      .finally(() => {
        isWaiting = false;
      });
  });

  return playing;
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    if (UNPAINTABLE_WARNING !== undefined) {
      $.ui.toast(UNPAINTABLE_WARNING);
    }
    game = await start($);
    backdrop = await readBackdrop($).catch(error => {
      logBusyStore($, error);
      return backdrop;
    });
    await $.command.register({
      name: COMMAND,
      description:
        'Open Little Tide Pool. "save" prints your save, "load <save>" takes one up, "backups" lists older saves, "restore <number>" goes back to one, "backdrop smooth" or "backdrop classic" chooses the desktop backdrop: every creature moved by the GPU, or ten still pictures a second.',
    });
    try {
      await $.theme.set(FULL_LOOK);
    } catch (error) {
      $.ui.log(String(error));
      await $.theme.set(BASE_LOOK);
    }
    void $.ui.open({id: PANE, title: 'Little Tide Pool'});

    return next(e);
  });

  on('command.run', {command: COMMAND}, async ($, e) => {
    if (game === undefined) {
      return {text: 'The pool is still filling. Try again in a moment.'};
    }
    const [verb, ...rest] = e.args.trim().split(/\s+/);
    const now = Date.now();
    if (verb === 'save') {
      return {text: game.exportSave(now)};
    }
    if (verb === 'backdrop') {
      const [word] = rest;
      if (word !== undefined && !isBackdrop(word)) {
        return {text: game.t('backdropWhich')};
      }
      backdrop = word ?? (backdrop === 'smooth' ? 'classic' : 'smooth');
      game.leaveStage();
      await update($, backdropFrame, count => count + 1);
      const said = {smooth: 'backdropSmooth', classic: 'backdropClassic'};
      try {
        await writeBackdrop($, backdrop);
      } catch (error) {
        logBusyStore($, error);
        return {text: game.t(said[backdrop]) + ' ' + game.t('backdropUnkept')};
      }
      return {text: game.t(said[backdrop])};
    }
    if (verb === 'load') {
      const playing = game;
      const text = rest.join('');
      let isKept = false;
      const notices = await inTurn(async () => {
        let told: Notice[] | null = null;
        isKept = await playing.play(() => {
          told = playing.importSave(text, now);
        }, now);
        return told as Notice[] | null;
      });
      if (notices === null) {
        return {text: game.t('badSave')};
      }
      if (!isKept) {
        await redraw($, game);
        return {text: game.t('poolBusy')};
      }
      tell($, notices);
      await redraw($, game);
    }
    if (verb === 'backups') {
      const backups = await game.backups();
      if (backups === null) {
        return {text: game.t('backupBusy')};
      }
      const lines = game.listBackups(backups, now);
      const head = game.t(lines.length ? 'backupHead' : 'backupNone');
      return {text: [head, ...lines].join('\n')};
    }
    if (verb === 'restore') {
      const playing = game;
      const backup = await playing.backupNumbered(Number(rest[0]));
      if (backup === null) {
        return {text: game.t('backupBusy')};
      }
      if (backup === undefined) {
        return {text: game.t('backupWhich')};
      }
      let isKept = false;
      const notices = await inTurn(async () => {
        let told: Notice[] | null = null;
        isKept = await playing.play(() => {
          told = playing.restore(backup, now);
        }, now);
        return told as Notice[] | null;
      });
      if (notices === null) {
        return {text: game.t('badSave')};
      }
      if (!isKept) {
        await redraw($, game);
        return {text: game.t('poolBusy')};
      }
      tell($, notices);
      await redraw($, game);
      await $.ui.open({id: PANE, title: game.t('title')});
      return {text: game.t('backupRestored')};
    }
    await $.ui.open({id: PANE, title: game.t('title')});

    return {text: game.t('tagline')};
  });

  on('prompt.submit', async ($, e, next) => {
    if (game !== undefined && isPlainMessage(e)) {
      const playing = game;
      void inTurn(() =>
        playing.play(() => playing.session.tap(), Date.now()),
      ).catch(error => logBusyStore($, error));
    }

    return next(e);
  });

  on('classic.PostToolUse', ($, e, next) => {
    game?.hear('tool');

    return next(e);
  });

  on('turn.complete', ($, e, next) => {
    if (isMainAnswer(e)) {
      game?.hear('turn');
    }

    return next(e);
  });

  on('ui.render', {component: 'Pane', requestId: PANE}, async ($, e) => {
    const elements = $.ui.resolve(e);
    await read($, gameSecond);
    if (game === undefined) {
      return <elements.Text dimColor>…</elements.Text>;
    }
    const playing = game;

    return renderPane(playing, {
      elements,
      now: Date.now(),
      isGlance: e.props.placement === 'widget',
      hasPictures: e.surface !== 'terminal',
      savedText: playing.tab === 'save' ? playing.exportSave(Date.now()) : '',
      act: change => () =>
        inTurn(async () => {
          await playing.play(() => {
            playing.word = '';
            change();
          }, Date.now());
          await redraw($, playing);
        }),
    });
  });

  on('ui.render', {component: 'Backdrop'}, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e);
    }
    if (e.props.scene !== BACKDROP_SCENE || game === undefined) {
      return next(e);
    }
    const {Shader, Svg} = $.ui.resolve(e);
    await read($, backdropFrame);

    if (backdrop === 'smooth' && e.surface === 'desktop') {
      const asked = Date.now();
      const {source, cover, isBlooming} = game.stageScene(asked);
      countBackdrop(
        $,
        asked,
        watchName(e.surface, backdrop, cover),
        source,
        source.includes(COVER_MARK),
      );
      const values = {bloom: isBlooming ? 1 : 0};
      const svg = <Svg source={source} alt={BACKDROP_ALT} />;
      if (cover <= 0.5) {
        return (
          <Shader
            module="../src/adapter/claude/stage_shader_cover_0_5.ts"
            values={values}
          >
            {svg}
          </Shader>
        );
      }
      if (cover <= 1) {
        return (
          <Shader
            module="../src/adapter/claude/stage_shader_cover_1.ts"
            values={values}
          >
            {svg}
          </Shader>
        );
      }
      return (
        <Shader module="../src/adapter/claude/stage_shader.ts" values={values}>
          {svg}
        </Shader>
      );
    }
    const classicAt = Date.now();
    const classic = game.backdropPicture(classicAt);
    countBackdrop($, classicAt, watchName(e.surface, backdrop), classic, false);
    return <Svg source={classic} alt={BACKDROP_ALT} />;
  });
};
