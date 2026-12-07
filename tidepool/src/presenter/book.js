/**
 * @fileoverview The book as plain values: what pearls buy, what the shore
 * can be arranged with, and the deeds done.
 */

import * as R from '../domain/residents.js';
import * as sim from '../domain/sim.js';

/**
 * @param {!Object<string, *>} state
 * @param {function(string, ...*): string} t A translator.
 * @return {{head: string, upgrades: !Array<!Object<string, *>>}}
 */
export function presentPearls(state, t) {
  const free = sim.pearlsFree(state);
  return {
    head: state.pearls
      ? t('pearlHead', free, state.pearls, sim.pearlMax(state))
      : t('pearlNone'),
    upgrades: sim.UPGRADES.map(upgrade => {
      const level = sim.upLevel(state, upgrade.id);
      const isMaxed = level >= upgrade.max;
      return {
        id: upgrade.id,
        name: t('up_' + upgrade.id),
        description: t('upd_' + upgrade.id),
        level: t('lvl', level, upgrade.max),
        isMaxed,
        cost: isMaxed ? t('maxed') : sim.fmt(sim.upCost(upgrade.id, level)),
        canBuy: sim.canUpgrade(state, upgrade.id),
      };
    }),
  };
}

/**
 * @param {!Object<string, *>} state
 * @param {function(string, ...*): string} t A translator.
 * @return {{head: string, shells: string, pieces: !Array<!Object<string, *>>}}
 */
export function presentDecor(state, t) {
  return {
    head: t('decorHead') + ' ' + t('decorFull', sim.DECOR_MAX),
    shells: t('shells', state.shells || 0),
    pieces: sim.DECOR.map(piece => {
      const owned = sim.decorOwned(state, piece.id);
      return {
        id: piece.id,
        name: t('d_' + piece.id),
        owned,
        ownedText: owned ? t('decorOwn', owned) : '',
        price: String(sim.decorPrice(state, piece.id)),
        canBuy: sim.canDecorate(state, piece.id),
      };
    }),
  };
}

/**
 * @param {!Object<string, *>} state
 * @param {function(string, ...*): string} t A translator.
 * @return {{head: string, deeds: !Array<{text: string, isDone: boolean}>}}
 */
export function presentDeeds(state, t) {
  const bonus = Math.round(sim.achCount(state) * sim.ACH_BONUS * 100);
  return {
    head: t('achHead', bonus),
    deeds: sim.ACHIEVEMENTS.map(deed => ({
      text: t('ach_' + deed.kind, sim.fmt(deed.n)),
      isDone: !!state.ach[deed.id],
    })),
  };
}

/**
 * @param {!Object<string, *>} state
 * @param {function(string, ...*): string} t A translator.
 * @return {{head: string, seen: number, total: number,
 *     forms: !Array<{id: string, name: string, stageName: string,
 *     isSeen: boolean, note: string}>}} Every form a resident can take,
 *     named once one has been seen, and how many have been.
 */
export function presentForms(state, t) {
  const seen = (state.res && state.res.seen) || {};
  const count = R.FORMS.filter(form => seen[form.id]).length;
  return {
    head: t('formsHead', count, R.FORMS.length),
    seen: count,
    total: R.FORMS.length,
    forms: R.FORMS.map(form => {
      const isSeen = !!seen[form.id];
      return {
        id: form.id,
        name: isSeen ? t('rf_' + form.id) : t('formUnseen'),
        stageName: t('stage_' + R.STAGES[form.stage]),
        isSeen,
        note: isSeen ? t('rd_' + form.id) : '',
      };
    }),
  };
}
