declare module 'claude-code' {
  interface PluginState {
    'little-tide-pool': {
      /** Counts the game's seconds: whoever draws the game reads it. */
      beat: Shaped<number>;
      /** Names the pool's look: whoever draws the picture reads it. */
      scene: Shaped<string>;
    };
  }
}
