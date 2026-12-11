import {TEXT} from './text.js';

const PLACE_FOR_VALUE = /\{(\d)\}/g;

export function languageFor(tag) {
  return String(tag || 'en')
    .toLowerCase()
    .startsWith('zh')
    ? 'zh'
    : 'en';
}

export function isLanguage(language) {
  return Object.prototype.hasOwnProperty.call(TEXT, language);
}

export function makeTranslator(language) {
  return (key, ...values) =>
    TEXT[language()][key].replace(PLACE_FOR_VALUE, (_, i) => values[i]);
}

export function minutesText(t, minutes) {
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}${t('h')} ${minutes % 60}${t('m')}`
    : `${minutes}${t('m')}`;
}

export function logoLines(language) {
  return TEXT[language].logo;
}
