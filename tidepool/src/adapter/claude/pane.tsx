import type {RenderElement} from 'claude-code';

import * as sim from '../../domain/sim.js';
import {
  presentDecor,
  presentDeeds,
  presentPearls,
} from '../../presenter/book.js';
import {presentHud} from '../../presenter/hud.js';
import {BUY_MODES, PORTRAIT_SIZE, type Game, type Tab} from './game.js';

export type PaneHost = {
  elements: any;
  act(change: () => void): () => Promise<void>;
  savedText: string;
  now: number;
  isGlance: boolean;
  hasPictures: boolean;
};

const TABS: readonly Tab[] = [
  'shop',
  'nest',
  'pearls',
  'decor',
  'deeds',
  'save',
];
const TAB_TEXT: Record<Tab, string> = {
  shop: 'fold',
  nest: 'tabNest',
  pearls: 'tabPearl',
  decor: 'tabDecor',
  deeds: 'tabAch',
  save: 'setTitle',
};

function shownTabs(hud: any): Tab[] {
  const hasNest = hud.nest.isShown;
  return TABS.filter(tab => tab !== 'nest' || hasNest);
}

export function renderPane(game: Game, host: PaneHost): RenderElement {
  const {Box, Text, Button} = host.elements;
  const t = game.t;
  const hud = presentHud(game.session, t, BUY_MODES[game.mode] ?? 1);
  const state = game.state;
  const tabs = shownTabs(hud);
  if (host.isGlance) {
    return (
      <Box flexDirection="column" gap="xs">
        {renderPool(game, host)}
        {renderCount(host, hud)}
        {renderNext(host, hud)}
      </Box>
    );
  }

  return (
    <Box flexDirection="column" gap="sm" padding="sm">
      {renderPool(game, host)}
      <Box flexDirection="row" gap="md" alignItems="center">
        {renderCount(host, hud)}
        <Box flexGrow={1} />
        <Button
          key="lang"
          label={t('lang')}
          plain
          onPress={host.act(() => game.toggleLanguage())}
        />
      </Box>
      {renderMeters(host, hud)}
      {renderNext(host, hud)}
      <Box flexDirection="row" gap="sm" flexWrap="wrap">
        <Button
          key="tap"
          label={'💧 ' + t('hintTap')}
          onPress={host.act(() => game.tap())}
        />
        <Button
          key="follow"
          label={hud.follow.text}
          variant={hud.follow.canFollow ? 'primary' : 'secondary'}
          dimColor={!hud.follow.canFollow}
          onPress={host.act(() => game.follow())}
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
      <Text key="follow-hint" size="footnote" dimColor>
        {hud.follow.hint}
      </Text>
      <Text italic>{game.word || hud.hint}</Text>
      <Box flexDirection="row" gap="xs" flexWrap="wrap">
        {tabs.map(tab => (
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
      {(game.tab === 'shop' || !tabs.includes(game.tab)) &&
        renderShop(game, host, hud)}
      {game.tab === 'nest' && hud.nest.isShown && renderNest(game, host, hud)}
      {game.tab === 'pearls' && renderPearls(game, host)}
      {game.tab === 'decor' && renderDecor(game, host)}
      {game.tab === 'deeds' && renderDeeds(game, host)}
      {game.tab === 'save' && renderSave(game, host)}
      {sim.HABITATS.length > 1 && state.pearls >= 0 && renderShores(game, host)}
    </Box>
  );
}

const MOST_POOL_WIDTH_PX = 4096;

const POOL_HEIGHT_PX = 300;
const GLANCE_HEIGHT_PX = 150;

const POOL_HEIGHT_HOLDER =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"/>';

function renderPool(game: Game, host: PaneHost): RenderElement | null {
  const {Box, Svg} = host.elements;
  if (!host.hasPictures) {
    return null;
  }

  const height = host.isGlance ? GLANCE_HEIGHT_PX : POOL_HEIGHT_PX;
  const done = game.effectsPicture(host.now);
  const pools = game.panePictures(host.now);
  const layer = (key: string, picture: RenderElement | false) => (
    <Box
      key={key}
      position="absolute"
      flexDirection="column"
      top={0}
      left={0}
      right={0}
    >
      {picture}
    </Box>
  );

  return (
    <Box flexDirection="column">
      <Svg
        source={POOL_HEIGHT_HOLDER}
        alt=""
        width={MOST_POOL_WIDTH_PX}
        height={height}
      />
      {pools.map((pool, place) =>
        layer(
          'pool-' + place,
          pool !== null && (
            <Svg
              source={pool.source}
              alt={pool.alt}
              isInteractive
              width={MOST_POOL_WIDTH_PX}
              height={height}
            />
          ),
        ),
      )}
      {done !== '' &&
        layer(
          'done',
          <Svg
            source={done}
            alt={game.word}
            width={MOST_POOL_WIDTH_PX}
            height={height}
          />,
        )}
    </Box>
  );
}

function renderCount(host: PaneHost, hud: any): RenderElement {
  const {Box, Text} = host.elements;

  return (
    <Box flexDirection="row" gap="md" alignItems="center">
      <Text size="title" weight="bold" tabular>
        {hud.nutrients}
      </Text>
      <Text color="success" tabular>
        {hud.rate}
      </Text>
    </Box>
  );
}

function renderMeters(host: PaneHost, hud: any): RenderElement {
  const {Box, Text, Progress} = host.elements;
  const rest = [hud.room.text, hud.pearls].filter(Boolean).join('  ·  ');

  return (
    <Box flexDirection="column" gap="xs">
      <Progress label={hud.cycle.text} value={hud.cycle.progress} max={100} />
      {hud.harmony.text && hud.harmony.tone === 'warn' && (
        <Text size="footnote" color="warning">
          {hud.harmony.text}
        </Text>
      )}
      {hud.harmony.text && hud.harmony.tone !== 'warn' && (
        <Progress
          label={hud.harmony.text}
          value={hud.harmony.progress}
          max={100}
          color="success"
        />
      )}
      <Text size="footnote" dimColor>
        {rest}
      </Text>
    </Box>
  );
}

function renderNext(host: PaneHost, hud: any): RenderElement | null {
  const {Text} = host.elements;
  if (!hud.next) {
    return null;
  }

  return (
    <Text size="footnote" dimColor>
      {'→ ' + hud.next}
    </Text>
  );
}

function renderPortrait(
  game: Game,
  host: PaneHost,
  id: string,
  name: string,
): RenderElement | null {
  const {Svg} = host.elements;
  if (!host.hasPictures) {
    return null;
  }

  return (
    <Svg
      source={game.icon(id)}
      alt={name}
      width={PORTRAIT_SIZE}
      height={PORTRAIT_SIZE}
    />
  );
}

function renderShop(game: Game, host: PaneHost, hud: any): RenderElement {
  const {Box, Text, Button} = host.elements;
  const t = game.t;
  const nextUnknownOnly = hud.cards.find((card: any) => card.isLocked);

  return (
    <Box flexDirection="column" gap="sm">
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
      {hud.cards
        .filter((card: any) => !card.isLocked)
        .map((card: any) => (
          <Box flexDirection="row" gap="sm" alignItems="center">
            {renderPortrait(game, host, card.id, card.name)}
            <Box flexDirection="column" flexGrow={1}>
              <Box flexDirection="row" gap="sm" alignItems="center">
                <Button
                  key={'buy-' + card.id}
                  label={`${card.name}  ${card.cost}`}
                  variant={card.canBuy ? 'primary' : 'secondary'}
                  dimColor={!card.canBuy}
                  onPress={host.act(() => game.buy(card.id))}
                />
                <Text tabular weight="bold">
                  {card.owned ? '×' + card.owned : ''}
                </Text>
                {card.hunger && (
                  <Text size="footnote" color="warning">
                    {card.hunger}
                  </Text>
                )}
              </Box>
              <Text size="footnote" dimColor>
                {card.info}
                {card.eaten ? ' · ' + card.eaten.text : ''}
              </Text>
            </Box>
          </Box>
        ))}
      {nextUnknownOnly && (
        <Text size="footnote" dimColor>
          ??? — {nextUnknownOnly.info}
        </Text>
      )}
      <Box flexDirection="row" gap="sm" flexWrap="wrap">
        <Button
          key="expand"
          label={hud.expand.text}
          dimColor={!hud.expand.canExpand}
          onPress={host.act(() => game.expand())}
        />
        {hud.tend.isShown && (
          <Button
            key="tend"
            label={hud.tend.text}
            dimColor={!hud.tend.canTend}
            onPress={host.act(() => game.tend())}
          />
        )}
        {hud.spring.isReady && (
          <Button
            key="spring"
            variant="primary"
            label={hud.spring.text}
            onPress={host.act(() => game.springTide(Date.now()))}
          />
        )}
      </Box>
    </Box>
  );
}

function renderNest(game: Game, host: PaneHost, hud: any): RenderElement {
  const {Box, Text, Button, Progress, Svg} = host.elements;
  const nest = hud.nest;
  const list: any[] = nest.residents;
  const shown = list.find(one => one.uid === game.nestPick) ?? list[0];
  const footnotes = [
    nest.slots,
    nest.slotNext,
    nest.gift,
    nest.stirred,
    nest.formsSeen,
  ].filter(Boolean);
  const dim = (text: string) =>
    text ? (
      <Text size="footnote" dimColor>
        {text}
      </Text>
    ) : null;

  return (
    <Box flexDirection="column" gap="sm">
      {list.length >= 2 && (
        <Box flexDirection="row" gap="xs" flexWrap="wrap">
          {list.map(one => (
            <Button
              key={'nest-pick-' + one.uid}
              label={one.name}
              variant={one === shown ? 'primary' : 'secondary'}
              onPress={host.act(() => game.pickResident(one.uid))}
            />
          ))}
        </Box>
      )}
      <Box flexDirection="row" gap="sm" alignItems="center">
        {host.hasPictures && shown.isKnown && (
          <Box key="nest-face">
            <Svg
              source={game.residentIcon(shown.form, shown.isAsleep)}
              alt={shown.formName}
              width={PORTRAIT_SIZE * 2}
              height={PORTRAIT_SIZE * 2}
            />
          </Box>
        )}
        <Box flexDirection="column" flexGrow={1}>
          <Text weight="bold">{shown.name}</Text>
          <Text>{shown.stageLine}</Text>
          <Text size="footnote">{shown.status}</Text>
        </Box>
      </Box>
      {shown.growth.text && (
        <Progress
          label={shown.growth.text}
          value={shown.growth.progress}
          max={100}
        />
      )}
      {shown.will && <Text>{'→ ' + shown.will}</Text>}
      {dim(shown.gauge)}
      {dim(shown.fork)}
      {dim(shown.how)}
      <Box flexDirection="row" gap="sm" flexWrap="wrap">
        {shown.molt.can && (
          <Button
            key="nest-molt"
            variant="primary"
            label={shown.molt.text}
            onPress={host.act(() => game.moltResident(shown.uid, shown.form))}
          />
        )}
        {shown.isKnown && (
          <Button
            key="nest-pet"
            label={shown.pet.text}
            dimColor={!shown.pet.can}
            onPress={host.act(() => game.petResident(shown.uid))}
          />
        )}
        {shown.feed.isShown && (
          <Button
            key="nest-feed"
            label={shown.feed.text}
            dimColor={!shown.feed.can}
            onPress={host.act(() => game.feedResident(shown.uid))}
          />
        )}
        {shown.isKnown && !shown.isEgg && !shown.isFinal && (
          <Button
            key="nest-diet"
            label={shown.diet.text}
            onPress={host.act(() =>
              game.setResidentDiet(shown.uid, shown.diet.next),
            )}
          />
        )}
        {shown.isKnown && !shown.isEgg && !shown.isFinal && (
          <Button
            key="nest-portion"
            label={shown.portion.text}
            onPress={host.act(() =>
              game.setResidentPortion(shown.uid, shown.portion.next),
            )}
          />
        )}
      </Box>
      {shown.releaseAsk && game.releasing === shown.uid && shown.canRelease && (
        <Box flexDirection="column" gap="xs">
          <Text size="footnote">{shown.releaseAsk}</Text>
          <Box flexDirection="row" gap="sm">
            <Button
              key="nest-release-yes"
              variant="primary"
              label={shown.releaseYes}
              onPress={host.act(() =>
                game.releaseResident(shown.uid, shown.form),
              )}
            />
            <Button
              key="nest-release-no"
              label={shown.releaseNo}
              onPress={host.act(() => game.askRelease(''))}
            />
          </Box>
        </Box>
      )}
      <Box flexDirection="row" gap="sm" flexWrap="wrap">
        <Button
          key="nest-auto"
          label={nest.auto.text}
          plain
          onPress={host.act(() => game.setAutoMolt(!nest.auto.isOn))}
        />
        {shown.isKnown && (
          <Button
            key="nest-name"
            label={game.t('resRename')}
            plain
            onPress={host.act(() =>
              game.renameResident(shown.uid, shown.nextName),
            )}
          />
        )}
        {shown.canRelease && game.releasing !== shown.uid && (
          <Button
            key="nest-release"
            label={game.t('resRelease')}
            plain
            onPress={host.act(() => game.askRelease(shown.uid))}
          />
        )}
      </Box>
      {dim(shown.note)}
      {dim(shown.route)}
      {footnotes.map(text => dim(text))}
    </Box>
  );
}

function renderPearls(game: Game, host: PaneHost): RenderElement {
  const {Box, Text, Button} = host.elements;
  const book = presentPearls(game.state, game.t);

  return (
    <Box flexDirection="column" gap="sm">
      <Text size="footnote">{book.head}</Text>
      {book.upgrades.map((upgrade: any) => (
        <Box flexDirection="column">
          <Box flexDirection="row" gap="sm" alignItems="center">
            <Button
              key={'up-' + upgrade.id}
              label={`${upgrade.name}  ${upgrade.cost}`}
              variant={upgrade.canBuy ? 'primary' : 'secondary'}
              dimColor={!upgrade.canBuy}
              onPress={host.act(() => game.upgrade(upgrade.id))}
            />
            <Text tabular weight="bold">
              {upgrade.level}
            </Text>
          </Box>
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
    <Box flexDirection="column" gap="sm">
      <Text size="footnote">{book.shells}</Text>
      {book.pieces.map((piece: any) => (
        <Box flexDirection="row" gap="sm" alignItems="center">
          {renderPortrait(game, host, 'd_' + piece.id, piece.name)}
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
      <Code source={host.savedText} />
      <Text size="footnote" dimColor>
        {t('loadSave')}: /tidepool load …
      </Text>
      <Text size="footnote" dimColor>
        {t('backupHint')}
      </Text>
      <Text size="footnote" dimColor>
        {t('stirHint')}
      </Text>
    </Box>
  );
}

function renderShores(game: Game, host: PaneHost): RenderElement {
  const {Box, Button, Text} = host.elements;
  const t = game.t;
  const state = game.state;

  return (
    <Box flexDirection="row" gap="xs" alignItems="center" flexWrap="wrap">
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
