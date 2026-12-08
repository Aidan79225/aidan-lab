declare module 'claude-code' {
  interface PluginState {
    'little-tide-pool': {
      /** Counts the game's seconds: whoever draws the game reads it. */
      beat: Shaped<number>;
      /** Counts the backdrop's frames: whoever draws the backdrop reads it. */
      frame: Shaped<number>;
    };
  }
}
