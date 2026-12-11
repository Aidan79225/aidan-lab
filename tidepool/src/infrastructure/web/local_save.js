function orIfStorageBlocked(use, blocked) {
  try {
    return use();
  } catch {
    return blocked;
  }
}

export function localSave(key) {
  return {
    read() {
      return orIfStorageBlocked(() => localStorage.getItem(key), null);
    },
    write(text) {
      return orIfStorageBlocked(() => {
        localStorage.setItem(key, text);
        return true;
      }, false);
    },
  };
}
