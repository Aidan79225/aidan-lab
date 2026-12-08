/**
 * @fileoverview The command line of the tools here, read.
 */

/**
 * @param {!Array<string>} words What follows the script's name.
 * @param {!Object<string, string>} known Each option's name, and what it
 *     is where it is not given ('' for none).
 * @return {!Object<string, string>} Every option's value. `--name value`
 *     and `--name=value` both set one; a name alone sets it to 'true'.
 */
export function optionsOf(words, known) {
  const options = {...known};
  for (let i = 0; i < words.length; i++) {
    const [, name, given] = /^--([^=]+)(?:=(.*))?$/.exec(words[i]) ?? [];
    if (name === undefined || !(name in known)) {
      throw new Error(
        `unknown argument ${words[i]}; the options are ` +
          Object.keys(known)
            .map(k => '--' + k)
            .join(' '),
      );
    }
    const next = words[i + 1];
    if (given !== undefined) {
      options[name] = given;
    } else if (next !== undefined && !/^--[a-zA-Z]/.test(next)) {
      options[name] = next;
      i++;
    } else {
      options[name] = 'true';
    }
  }
  return options;
}

/**
 * @param {string} list Numbers with commas between: '0,1.5,7'.
 * @return {!Array<string>} Each as it was written.
 */
export function listOf(list) {
  const all = list
    .split(',')
    .map(part => part.trim())
    .filter(part => part !== '');
  for (const part of all) {
    if (!Number.isFinite(Number(part))) {
      throw new Error(`not a number: ${part}`);
    }
  }
  return all;
}
