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

// The trial `/tidepool trial` steps through, until Claude restarts: off; one
// swimmer that the GPU moves, over one picture held from the moment
// `heldAt` that leaves it out (src/adapter/claude/gpu_swim.js); the same
// with a crowd of copies of it; and the stage, every creature but an egg
// drawn by the GPU over a picture of the pool without them
// (src/adapter/claude/stage.js).
const TRIAL_STEPS = ['off', 'swim', 'crowd', 'stage'] as const;
let trial: (typeof TRIAL_STEPS)[number] = 'off';
let heldAt = 0;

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
  // The backdrop is a still picture painted afresh ten times a second, which
  // the app shows for far less than a picture that moves by itself. A frame
  // still waiting to be drawn leaves the next one out.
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
    await $.command.register({
      name: COMMAND,
      description:
        'Open Little Tide Pool. "save" prints your save, "load <save>" takes one up, "backups" lists older saves, "restore <number>" goes back to one, "trial" steps the GPU trial: one swimmer, then a crowd, then every creature, then off.',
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
    if (verb === 'trial') {
      const next = (TRIAL_STEPS.indexOf(trial) + 1) % TRIAL_STEPS.length;
      trial = TRIAL_STEPS[next] ?? 'off';
      // the stage starts afresh each time it is come to
      game.leaveStage();
      if (trial === 'swim') {
        // the swimmer and the crowd keep one picture: a new one would start
        // the GPU over
        heldAt = now;
      }
      await update($, frame, count => count + 1);
      const said = {
        off: 'trialOff',
        swim: 'trialSwim',
        crowd: 'trialCrowd',
        stage: 'trialStage',
      };
      return {text: game.t(said[trial])};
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

    if (trial === 'stage' && e.surface === 'desktop') {
      // The stage: a picture of the pool with nobody in it, every creature
      // carried in a den at its foot, which the GPU draws where each is at
      // every frame. The picture stays as long as its creatures look the
      // same, a few minutes at most.
      return (
        <Shader module="../src/adapter/claude/stage_shader.ts">
          <Svg source={game.stagePicture(Date.now())} alt={alt} />
        </Shader>
      );
    }
    if (trial !== 'off' && e.surface === 'desktop') {
      // The trial: the picture of the moment it began, its swimmer left out
      // of the pool and carried in a corner, which the GPU draws where it
      // swims, and in the crowd many times over. Going from the swimmer to
      // the crowd changes only a value, which keeps it playing.
      const crowd = trial === 'crowd' ? 1 : 0;
      return (
        <Shader
          module="../src/adapter/claude/gpu_swim_shader.ts"
          values={{crowd}}
        >
          <Svg source={game.backdropPicture(heldAt, true)} alt={alt} />
        </Shader>
      );
    }

    // Ten still pictures a second, each with fading copies of what moves
    // where it was a moment before. An image, not a frame of its own: the
    // app draws an image for less.
    return <Svg source={game.backdropPicture(Date.now())} alt={alt} />;
  });
};
