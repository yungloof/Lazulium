import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const steamMockState: { steamPath?: string; accountDirs: string[] } = { steamPath: undefined, accountDirs: [] };

vi.mock('../../src/main/services/scanners/steam-scanner.service', () => ({
  findSteamPath: vi.fn(async () => steamMockState.steamPath),
  getAccountDirs: vi.fn(async () => steamMockState.accountDirs)
}));

import { readSteamFriendIds, steamFriendIdsFromLocalConfig } from '../../src/main/services/social/steam-friends';

const BASE = 76561197960265728n;
const id64 = (accountId: number) => (BASE + BigInt(accountId)).toString();

// Trecho no formato do localconfig.vdf: amigos por id de 32 bits, misturados com chaves que não são amigos
const localConfig = (own = '1000') => `"UserLocalConfigStore"
{
  "friends"
  {
    "PersonaName"		"Eu"
    "communitypreferences"		"abc"
    "${own}"
    {
      "name"		"Eu mesmo"
    }
    "2002"
    {
      "name"		"Amigo A"
      "avatar"		"ffff"
      "NameHistory"
      {
        "0"		"Nome antigo"
      }
    }
    "3003"
    {
      "name"		"Amigo B"
    }
    "4004"		"não é bloco"
    "0"
    {
      "name"		"Zero"
    }
    "99999999999"
    {
      "name"		"Grande demais"
    }
  }
  "Software"
  {
    "5005"
    {
      "name"		"Fora do bloco de amigos"
    }
  }
}`;

describe('amigos da Steam no localconfig.vdf', () => {
  it('pega só os ids numéricos de amigos, em SteamID64, sem a própria conta', () => {
    expect(steamFriendIdsFromLocalConfig(localConfig(), '1000')).toEqual([id64(2002), id64(3003)]);
  });

  it('aceita a chave da raiz com outra caixa e arquivo sem amigos', () => {
    expect(steamFriendIdsFromLocalConfig(localConfig().replace('UserLocalConfigStore', 'userlocalconfigstore'), '1000')).toEqual([id64(2002), id64(3003)]);
    expect(steamFriendIdsFromLocalConfig('"UserLocalConfigStore"\n{\n}')).toEqual([]);
    expect(steamFriendIdsFromLocalConfig('lixo')).toEqual([]);
  });
});

describe('readSteamFriendIds', () => {
  let steamPath: string;

  beforeEach(() => {
    steamPath = mkdtempSync(join(tmpdir(), 'lazulium-steam-'));
    steamMockState.steamPath = steamPath;
    steamMockState.accountDirs = [];
  });

  const writeAccount = (accountId: string) => {
    const dir = join(steamPath, 'userdata', accountId);
    mkdirSync(join(dir, 'config'), { recursive: true });
    writeFileSync(join(dir, 'config', 'localconfig.vdf'), localConfig(accountId));
    return dir;
  };

  it('usa a pasta da conta da Steam ligada ao Lazulium', async () => {
    writeAccount('1000');
    expect(await readSteamFriendIds(id64(1000))).toEqual([id64(2002), id64(3003)]);
  });

  it('sem a conta, só lê quando o PC tem uma conta da Steam', async () => {
    const a = writeAccount('1000');
    steamMockState.accountDirs = [a];
    expect(await readSteamFriendIds()).toEqual([id64(2002), id64(3003)]);
    steamMockState.accountDirs = [a, writeAccount('7007')];
    expect(await readSteamFriendIds()).toBeNull();
  });

  it('sem Steam ou sem o arquivo, devolve null', async () => {
    expect(await readSteamFriendIds(id64(1000))).toBeNull();
    steamMockState.steamPath = undefined;
    expect(await readSteamFriendIds(id64(1000))).toBeNull();
  });
});
