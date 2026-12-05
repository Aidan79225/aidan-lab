/**
 * @fileoverview Turns a key and its values into a sentence in one language.
 */

import {TEXT} from './text.js';

/**
 * @param {string} tag A language tag, as a browser or a setting gives it.
 * @return {string} The language of ours that suits it.
 */
export function languageFor(tag) {
  return String(tag || 'en')
    .toLowerCase()
    .startsWith('zh')
    ? 'zh'
    : 'en';
}

/**
 * @param {string} language
 * @return {boolean} Whether the game speaks it.
 */
export function isLanguage(language) {
  return Object.prototype.hasOwnProperty.call(TEXT, language);
}

/**
 * @param {function(): string} language Asked at every call, so a change of
 *     language needs no new translator.
 * @return {function(string, ...*): string}
 */
export function makeTranslator(language) {
  return (key, ...values) =>
    TEXT[language()][key].replace(/\{(\d)\}/g, (_, i) => values[i]);
}

/**
 * @param {function(string, ...*): string} t
 * @param {number} minutes
 * @return {string} That long, in hours and minutes.
 */
export function spanText(t, minutes) {
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}${t('h')} ${minutes % 60}${t('m')}`
    : `${minutes}${t('m')}`;
}

/**
 * @param {string} language
 * @return {!Array<string>} The game's name, as the lines of its title.
 */
export function logoLines(language) {
  return TEXT[language].logo;
}
