/**
 * @fileoverview Keeps the save in this browser.
 */

/**
 * @param {string} key
 * @return {{read: function(): ?string, write: function(string): boolean}}
 */
export function localSave(key) {
  return {
    read() {
      try {
        return localStorage.getItem(key);
      } catch (e) {
        // storage may be blocked in an iframe
        return null;
      }
    },
    write(text) {
      try {
        localStorage.setItem(key, text);
        return true;
      } catch (e) {
        return false;
      }
    },
  };
}
