import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Data kept on the phone for working offline (MU-064): the outbox and copies of the class
 * list, subjects and surahs. Keys carry the account id, so one account never reads another's.
 * Never used for tokens or passwords: those live only in SecureStore.
 */
const PREFIX = 'muallim.offline.';

const keyFor = (userId: string, name: string) => `${PREFIX}${userId}.${name}`;

export async function readOffline<T>(userId: string, name: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId, name));
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null; // unreadable copy: behave as if there were none
  }
}

export async function writeOffline(userId: string, name: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(keyFor(userId, name), JSON.stringify(value));
}

/** Remove offline data of every account except `keepUserId` (all of it when omitted). */
export async function clearOffline(keepUserId?: string): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const keep = keepUserId === undefined ? null : `${PREFIX}${keepUserId}.`;
  const remove = keys.filter((key) => key.startsWith(PREFIX) && !(keep && key.startsWith(keep)));
  if (remove.length) {
    await AsyncStorage.multiRemove(remove);
  }
}
