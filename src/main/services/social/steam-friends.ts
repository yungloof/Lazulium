import { readFile } from 'fs/promises';
import { basename, join } from 'path';
import { findSteamPath, getAccountDirs } from '../scanners/steam-scanner.service';
import { parseVdf, vdfGetObject } from '../scanners/vdf-parser';

const STEAMID64_BASE = 76561197960265728n;
const MAX_ACCOUNT_ID = 2n ** 32n;
export const MAX_STEAM_FRIENDS = 2_000; // O servidor também corta aqui

// Amigos que o cliente da Steam guarda no localconfig.vdf da conta:
// UserLocalConfigStore > friends > <id da conta em 32 bits> { name, avatar, NameHistory }.
// As outras chaves desse bloco (PersonaName, preferências) não são números. A própria conta fica de fora.
export function steamFriendIdsFromLocalConfig(text: string, ownAccountId?: string): string[] {
  const friends = vdfGetObject(vdfGetObject(parseVdf(text), 'userlocalconfigstore'), 'friends');
  const ids: string[] = [];
  for (const key of Object.keys(friends ?? {})) {
    if (!/^\d{1,10}$/.test(key) || key === ownAccountId || !vdfGetObject(friends, key)) continue;
    const accountId = BigInt(key);
    if (accountId <= 0n || accountId >= MAX_ACCOUNT_ID) continue;
    ids.push((STEAMID64_BASE + accountId).toString());
    if (ids.length >= MAX_STEAM_FRIENDS) break;
  }
  return ids;
}

// A conta da Steam é a mesma do login da conta Lazulium. Sem ela, só vale se o PC tiver uma conta só:
// misturar os amigos de outra pessoa que usa o mesmo PC sugeriria gente que você nem conhece.
export async function readSteamFriendIds(steamId64?: string): Promise<string[] | null> {
  const steamPath = await findSteamPath();
  if (!steamPath) return null;
  let accountDir: string | undefined;
  if (steamId64 && /^7656\d{13}$/.test(steamId64)) {
    accountDir = join(steamPath, 'userdata', (BigInt(steamId64) - STEAMID64_BASE).toString());
  } else {
    const dirs = await getAccountDirs(steamPath);
    if (dirs.length === 1) accountDir = dirs[0];
  }
  if (!accountDir) return null;
  try {
    return steamFriendIdsFromLocalConfig(await readFile(join(accountDir, 'config', 'localconfig.vdf'), 'utf-8'), basename(accountDir));
  } catch {
    return null;
  }
}
