/**
 * @fileoverview Little Tide Pool inside Claude. This file only wires things
 * together: the game's rules and flow live under src/ and are the very ones
 * the web page runs.
 */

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
  UNPAINTABLE,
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

// Whoever draws the game reads `beat`, which moves every second; whoever
// draws the backdrop reads `frame`, which moves ten times a second.
const beat = atom({plugin: 'little-tide-pool', key: 'beat'} as const, 0, {
  shape: 'beat-1',
});
const frame = atom({plugin: 'little-tide-pool', key: 'frame'} as const, 0, {
  shape: 'frame-1',
});

// The one game of the session. A reload starts the module over, and the
// game with it, from what the store kept.
let game: Game | undefined;
let ticks = 0;

// The backdrop on the desktop, as `/tidepool backdrop` last chose it:
// smooth, every creature but an egg drawn by the GPU over a picture of the
// pool without them (src/adapter/claude/stage.js); or classic, ten still
// pictures a second, for a GPU that plays no shader.
let backdrop: Backdrop = 'smooth';

// Every session plays the one pool, so each looks at the store before it
// does anything to the pool. Those turns are taken one at a time: two at
// once could take up a pool over a change just made to it.
let turns: Promise<unknown> = Promise.resolve();

function inTurn<T>(turn: () => Promise<T>): Promise<T> {
  const taken = turns.then(turn, turn);
  turns = taken.catch(() => undefined);
  return taken;
}

// A store another session is writing to refuses this one for a moment. The
// next tick tries again, so it is nothing to tell the person: it goes to the
// debug log alone.
function busy($: EngineInterface, error: unknown): void {
  $.ui.log(String(error), {to: 'debug'});
}

function tell($: EngineInterface, notices: readonly Notice[]): void {
  for (const notice of notices) {
    $.ui.toast(notice.text);
  }
}

async function redraw($: EngineInterface, playing: Game): Promise<void> {
  await update($, beat, count => count + 1);
}

async function pass($: EngineInterface, playing: Game): Promise<void> {
  const at = Date.now();
  await playing.look(at);
  // the work heard of since the last pass stirs the pool as it now stands
  playing.stir();
  tell($, playing.tick(at));
  const isDue = ++ticks % SAVE_EVERY_TICKS === 0;
  if (playing.takeNews() || isDue) {
    await playing.save(at);
  }
  // time away is told by the session whose save kept what it paid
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
    // a store too busy to be read: the first tick takes the pool up instead
    busy($, error);
  }
  tell($, playing.claimDaily(new Date(now)));
  await playing.save(now).catch(error => busy($, error));
  tell($, playing.takeReturn());
  // Ten times a second the backdrop is drawn again. For the classic backdrop
  // and on a phone, that paints a new still picture, which the app shows for
  // far less than a picture that moves by itself; the stage keeps its one
  // picture, which the GPU moves, until its creatures change. A frame still
  // waiting to be drawn leaves the next one out.
  let isDrawing = false;
  $.clock.every(BACKDROP_FRAME_MS, () => {
    if (isDrawing) {
      return;
    }
    isDrawing = true;
    void update($, frame, count => count + 1)
      .catch(error => busy($, error))
      .finally(() => {
        isDrawing = false;
      });
  });
  // a tick waits its turn; while one is still waiting, the next is left out
  let isWaiting = false;
  $.clock.every(TICK_MS, () => {
    if (isWaiting) {
      return;
    }
    isWaiting = true;
    void inTurn(() => pass($, playing))
      .catch(error => busy($, error))
      .finally(() => {
        isWaiting = false;
      });
  });

  return playing;
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    if (UNPAINTABLE !== undefined) {
      $.ui.toast(UNPAINTABLE);
    }
    game = await start($);
    backdrop = await readBackdrop($).catch(error => {
      busy($, error);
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
      // an older app may not take style or sound: the colours and pool stay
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
      // with no word, the other one
      backdrop = word ?? (backdrop === 'smooth' ? 'classic' : 'smooth');
      // the stage starts afresh each time it is come to
      game.leaveStage();
      await update($, frame, count => count + 1);
      const said = {smooth: 'backdropSmooth', classic: 'backdropClassic'};
      try {
        await writeBackdrop($, backdrop);
      } catch (error) {
        busy($, error);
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

  // every message sent is a ripple in the pool
  on('prompt.submit', async ($, e, next) => {
    if (game !== undefined && !e.command) {
      const playing = game;
      void inTurn(() =>
        playing.play(() => playing.session.tap(), Date.now()),
      ).catch(error => busy($, error));
    }

    return next(e);
  });

  // work Claude does stirs the water. It is only counted here, and given
  // to the pool by the next tick: a tool call or an answer waits for nothing
  on('classic.PostToolUse', ($, e, next) => {
    game?.hear('tool');

    return next(e);
  });

  on('turn.complete', ($, e, next) => {
    // a subagent's tools were heard already; its end is not the answer
    if (e.agentId === undefined && e.reason === 'answer') {
      game?.hear('turn');
    }

    return next(e);
  });

  on('ui.render', {component: 'Pane', requestId: PANE}, async ($, e) => {
    const elements = $.ui.resolve(e);
    await read($, beat);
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
    await read($, frame);
    const alt =
      'Your tide pool: sand, rocks, weed, and everyone who lives there';

    if (backdrop === 'smooth' && e.surface === 'desktop') {
      // The stage: a picture of the pool with nobody in it and nothing that
      // moves by the clock, every creature carried in a den at its foot,
      // which the GPU draws where each is at every frame, with the light
      // of the day and the tide. The picture stays as long as its
      // creatures look the same. Where it starts it lies for a few seconds
      // under a cover, the pool as a plain picture shows it, which the
      // shader shows as it is: until a shader first draws, the app shows
      // the picture under it alone. Then the game hands the same picture
      // without the cover. Where the app plays no shader (Reduce Motion, a
      // GPU too slow), the cover is taken off all the same and leaves the
      // pool with nobody in it and the den at its foot, as at midday with
      // the tide out whatever the hour, which no hook can tell:
      // `/tidepool backdrop classic` is for that. The bloom is no part of
      // the picture: the shader is told of it.
      // The shader file is the one that declares the least the creatures
      // cover (tools/stage_shaders.js): the app draws the sharper for it.
      const asked = Date.now();
      const {source, cover, isBlooming} = game.stageScene(asked);
      countBackdrop(
        $,
        asked,
        e.surface + ' stage ' + cover,
        source,
        source.includes('id="pool-cover"'),
      );
      const values = {bloom: isBlooming ? 1 : 0};
      const svg = <Svg source={source} alt={alt} />;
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
    // Classic, and on a phone: ten still pictures a second, each with fading copies of what moves
    // where it was a moment before. An image, not a frame of its own: the
    // app draws an image for less.
    const classicAt = Date.now();
    const classic = game.backdropPicture(classicAt);
    countBackdrop($, classicAt, e.surface + ' ' + backdrop, classic, false);
    return <Svg source={classic} alt={alt} />;
  });
};
