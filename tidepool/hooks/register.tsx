/**
 * @fileoverview Little Tide Pool inside Claude. This file only wires things
 * together: the game's rules and flow live under src/ and are the very ones
 * the web page runs.
 */

import {atom, read, update} from 'claude-code';
import type {EngineInterface, Register} from 'claude-code';

import {Game, type Notice} from '../src/adapter/claude/game.js';
import {
  BACKDROP_SCENE,
  BASE_LOOK,
  FULL_LOOK,
  UNPAINTABLE,
} from '../src/adapter/claude/look.js';
import {renderPane} from '../src/adapter/claude/pane.js';
import {storeSave} from '../src/infrastructure/claude/store_save.js';

const PANE = 'tide-pool';
const COMMAND = 'tidepool';
const TICK_MS = 1000;
const SAVE_EVERY_TICKS = 15;

// Whoever draws the game reads `beat`, which moves every second; whoever
// draws only the picture reads `scene`, which moves when the pool looks new.
const beat = atom({plugin: 'little-tide-pool', key: 'beat'} as const, 0, {
  shape: 'beat-1',
});
const scene = atom({plugin: 'little-tide-pool', key: 'scene'} as const, '', {
  shape: 'scene-1',
});

// The one game of the session. A reload starts the module over, and the
// game with it, from what the store kept.
let game: Game | undefined;
let ticks = 0;

function tell($: EngineInterface, notices: readonly Notice[]): void {
  for (const notice of notices) {
    $.ui.toast(notice.text);
  }
}

async function redraw($: EngineInterface, playing: Game): Promise<void> {
  await update($, beat, count => count + 1);
  const look = playing.backdropKey();
  if (look !== (await read($, scene))) {
    await update($, scene, () => look);
  }
}

async function pass($: EngineInterface, playing: Game): Promise<void> {
  const at = Date.now();
  tell($, playing.tick(at));
  if (++ticks % SAVE_EVERY_TICKS === 0) {
    await playing.save(at);
  }
  await redraw($, playing);
}

async function start($: EngineInterface): Promise<Game> {
  const playing = new Game(storeSave($));
  const now = Date.now();
  tell($, await playing.load(now));
  tell($, playing.claimDaily(new Date(now)));
  await playing.save(now);
  $.clock.every(TICK_MS, () => {
    void pass($, playing);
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
        'Open Little Tide Pool. "save" prints your save, "load <save>" takes one up.',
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
    if (verb === 'load') {
      const notices = game.importSave(rest.join(''), now);
      if (notices === null) {
        return {text: game.t('badSave')};
      }
      tell($, notices);
      await game.save(now);
      await redraw($, game);
    }
    await $.ui.open({id: PANE, title: game.t('title')});

    return {text: game.t('tagline')};
  });

  // every message sent is a ripple in the pool
  on('prompt.submit', async ($, e, next) => {
    if (game !== undefined && !e.command) {
      game.session.tap();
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
      act: change => async () => {
        playing.word = '';
        change();
        await playing.save(Date.now());
        await redraw($, playing);
      },
    });
  });

  on('ui.render', {component: 'Backdrop'}, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e);
    }
    if (e.props.scene !== BACKDROP_SCENE || game === undefined) {
      return next(e);
    }
    const {Svg} = $.ui.resolve(e);
    await read($, scene);

    return (
      <Svg
        source={game.backdropPicture(Date.now())}
        alt="Your tide pool: sand, rocks, weed, and everyone who lives there"
        isInteractive
      />
    );
  });
};
