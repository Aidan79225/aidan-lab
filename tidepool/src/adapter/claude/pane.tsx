/**
 * @fileoverview The game as a pane beside the conversation: the counters,
 * the pool, and a page of buttons for each thing the player can do.
 */

import type {RenderElement} from 'claude-code';

import * as sim from '../../domain/sim.js';
import {
  presentDecor,
  presentDeeds,
  presentPearls,
} from '../../presenter/book.js';
import {presentHud} from '../../presenter/hud.js';
import {BUY_MODES, type Game, type Tab} from './game.js';

/** What the pane asks of whoever hosts it. */
export type PaneHost = {
  /** The elements of the surface the pane is drawn on. */
  elements: any;
  /** Runs one thing the player did, then saves and redraws. */
  act(change: () => void): () => Promise<void>;
  /** The save as text, shown on the save page. */
  savedText: string;
};

const TABS: readonly Tab[] = ['shop', 'pearls', 'decor', 'deeds', 'save'];
const TAB_TEXT: Record<Tab, string> = {
  shop: 'fold',
  pearls: 'tabPearl',
  decor: 'tabDecor',
  deeds: 'tabAch',
  save: 'setTitle',
};

/** The whole pane. */
export function renderPane(game: Game, host: PaneHost): RenderElement {
  const {Box, Text, Button, Svg} = host.elements;
  const t = game.t;
  const hud = presentHud(game.session, t, BUY_MODES[game.mode] ?? 1);
  const state = game.state;
  const chips = [hud.cycle.text, hud.harmony.text, hud.room.text, hud.pearls]
    .filter(Boolean)
    .join('  ·  ');

  return (
    <Box flexDirection="column" gap="sm" padding="sm">
      <Box flexDirection="row" gap="md" alignItems="center">
        <Text size="title" weight="bold" tabular>
          {hud.nutrients}
        </Text>
        <Text color="success" tabular>
          {hud.rate}
        </Text>
        <Box flexGrow={1} />
        <Button
          key="lang"
          label={t('lang')}
          plain
          onPress={host.act(() => game.toggleLanguage())}
        />
      </Box>
      <Text size="footnote" dimColor>
        {chips}
      </Text>
      <Svg source={game.panePicture()} alt={t('title')} isInteractive />
      <Box flexDirection="row" gap="sm" flexWrap="wrap">
        <Button
          key="tap"
          label={'💧 ' + t('hintTap')}
          onPress={host.act(() => game.tap())}
        />
        {game.session.drifts.length > 0 && (
          <Button
            key="bubble"
            variant="primary"
            label={`✨ ${t('hintHigh')} (${game.session.drifts.length})`}
            onPress={host.act(() => game.catchBubble())}
          />
        )}
        {game.session.canGreet() && (
          <Button
            key="greet"
            variant="primary"
            label={`👋 ${t(game.session.visitor?.id ?? '')}`}
            onPress={host.act(() => game.greet())}
          />
        )}
      </Box>
      <Text italic>{game.word || hud.hint}</Text>
      <Box flexDirection="row" gap="xs" flexWrap="wrap">
        {TABS.map(tab => (
          <Button
            key={'tab-' + tab}
            label={t(TAB_TEXT[tab])}
            variant={tab === game.tab ? 'primary' : 'secondary'}
            onPress={host.act(() => {
              game.tab = tab;
            })}
          />
        ))}
      </Box>
      {game.tab === 'shop' && renderShop(game, host, hud)}
      {game.tab === 'pearls' && renderPearls(game, host)}
      {game.tab === 'decor' && renderDecor(game, host)}
      {game.tab === 'deeds' && renderDeeds(game, host)}
      {game.tab === 'save' && renderSave(game, host)}
      {sim.HABITATS.length > 1 && state.pearls >= 0 && renderShores(game, host)}
    </Box>
  );
}

function renderShop(game: Game, host: PaneHost, hud: any): RenderElement {
  const {Box, Text, Button} = host.elements;
  const t = game.t;

  return (
    <Box flexDirection="column" gap="xs">
      <Box flexDirection="row" gap="xs">
        {Object.keys(BUY_MODES).map(mode => (
          <Button
            key={'mode-' + mode}
            label={mode === 'max' ? t('max') : '×' + mode}
            variant={mode === game.mode ? 'primary' : 'secondary'}
            onPress={host.act(() => {
              game.mode = mode;
            })}
          />
        ))}
      </Box>
      {hud.cards.map((card: any) =>
        card.isLocked ? (
          <Text dimColor>??? — {card.info}</Text>
        ) : (
          <Box flexDirection="row" gap="sm" alignItems="center">
            <Button
              key={'buy-' + card.id}
              label={`${card.name}  ${card.cost}`}
              variant={card.canBuy ? 'primary' : 'secondary'}
              dimColor={!card.canBuy}
              onPress={host.act(() => game.buy(card.id))}
            />
            <Text tabular weight="bold">
              {card.owned ? String(card.owned) : ''}
            </Text>
            <Text size="footnote" dimColor>
              {card.info}
              {card.eaten ? ' · ' + card.eaten.text : ''}
            </Text>
            {card.hunger && (
              <Text size="footnote" color="warning">
                {card.hunger}
              </Text>
            )}
          </Box>
        ),
      )}
      <Button
        key="expand"
        label={hud.expand.text}
        dimColor={!hud.expand.canExpand}
        onPress={host.act(() => game.expand())}
      />
      {hud.spring.isReady && (
        <Button
          key="spring"
          variant="primary"
          label={hud.spring.text}
          onPress={host.act(() => game.springTide())}
        />
      )}
    </Box>
  );
}

function renderPearls(game: Game, host: PaneHost): RenderElement {
  const {Box, Text, Button} = host.elements;
  const book = presentPearls(game.state, game.t);

  return (
    <Box flexDirection="column" gap="xs">
      <Text size="footnote">{book.head}</Text>
      {book.upgrades.map((upgrade: any) => (
        <Box flexDirection="row" gap="sm" alignItems="center">
          <Button
            key={'up-' + upgrade.id}
            label={`${upgrade.name}  ${upgrade.cost}`}
            variant={upgrade.canBuy ? 'primary' : 'secondary'}
            dimColor={!upgrade.canBuy}
            onPress={host.act(() => game.upgrade(upgrade.id))}
          />
          <Text tabular>{upgrade.level}</Text>
          <Text size="footnote" dimColor>
            {upgrade.description}
          </Text>
        </Box>
      ))}
    </Box>
  );
}

function renderDecor(game: Game, host: PaneHost): RenderElement {
  const {Box, Text, Button} = host.elements;
  const t = game.t;
  const book = presentDecor(game.state, t);

  return (
    <Box flexDirection="column" gap="xs">
      <Text size="footnote">{book.shells}</Text>
      {book.pieces.map((piece: any) => (
        <Box flexDirection="row" gap="sm" alignItems="center">
          <Button
            key={'decor-' + piece.id}
            label={`${piece.name}  🐚 ${piece.price}`}
            variant={piece.canBuy ? 'primary' : 'secondary'}
            dimColor={!piece.canBuy}
            onPress={host.act(() => game.decorate(piece.id))}
          />
          <Text size="footnote" dimColor>
            {piece.ownedText}
          </Text>
          {piece.owned > 0 && (
            <Button
              key={'away-' + piece.id}
              label={t('putAway')}
              plain
              onPress={host.act(() => game.putAway(piece.id))}
            />
          )}
        </Box>
      ))}
    </Box>
  );
}

function renderDeeds(game: Game, host: PaneHost): RenderElement {
  const {Box, Text} = host.elements;
  const book = presentDeeds(game.state, game.t);

  return (
    <Box flexDirection="column">
      <Text size="footnote">{book.head}</Text>
      {book.deeds.map((deed: any) => (
        <Text size="footnote" dimColor={!deed.isDone}>
          {deed.isDone ? '✓ ' : '· '}
          {deed.text}
        </Text>
      ))}
    </Box>
  );
}

function renderSave(game: Game, host: PaneHost): RenderElement {
  const {Box, Text, Code} = host.elements;
  const t = game.t;

  return (
    <Box flexDirection="column" gap="xs">
      <Text size="footnote">{t('copyHint')}</Text>
      <Code>{host.savedText}</Code>
      <Text size="footnote" dimColor>
        {t('loadSave')}: /tidepool load …
      </Text>
    </Box>
  );
}

function renderShores(game: Game, host: PaneHost): RenderElement {
  const {Box, Button, Text} = host.elements;
  const t = game.t;
  const state = game.state;

  return (
    <Box flexDirection="row" gap="xs" alignItems="center">
      {sim.HABITATS.map((habitat: {id: string; pearls: number}) =>
        sim.habOpen(state, habitat.id) ? (
          <Button
            key={'shore-' + habitat.id}
            label={t('h_' + habitat.id)}
            variant={habitat.id === sim.habOf(state) ? 'primary' : 'secondary'}
            onPress={host.act(() => game.goTo(habitat.id, Date.now()))}
          />
        ) : (
          <Text size="footnote" dimColor>
            {t('h_' + habitat.id)}: {t('habLocked', habitat.pearls)}
          </Text>
        ),
      )}
    </Box>
  );
}
