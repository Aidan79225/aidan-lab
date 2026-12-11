import type {EngineInterface} from 'claude-code';

const SAVE = 'save';
const BACKUPS = 'backups';

function versionedEntry($: EngineInterface, key: string) {
  return {
    async read(): Promise<{save: unknown; version: number}> {
      const {value, version} = await $.store.get(key, {isVersioned: true});
      return {save: value ?? null, version};
    },
    async write(
      save: unknown,
      version: number,
    ): Promise<{isKept: boolean; version: number}> {
      const result = await $.store.set(key, save as never, {
        ifVersion: version,
      });
      return {isKept: result.isSet, version: result.version};
    },
  };
}

export function storeSave($: EngineInterface) {
  return versionedEntry($, SAVE);
}

export function storeBackups($: EngineInterface) {
  return versionedEntry($, BACKUPS);
}
