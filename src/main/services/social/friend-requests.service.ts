import { FriendRequest, FriendRequestResult, FriendRequestsEvent, SocialUser, SteamFriendSuggestion, SteamFriendsResult } from '@shared/types/social';
import { db } from '../../database/db';
import { notify } from '../../app-shell';
import { socialService } from './social.service';
import { readSteamFriendIds } from './steam-friends';

// Amigos da Steam que já usam o Lazulium e pedidos de amizade, para adicionar sem código de convite.
// Procurar manda ao servidor os ids da lista de amigos que a Steam guarda no PC; o servidor responde quem tem conta
// e não guarda a lista. Só depois que a pessoa autoriza neste PC (docs/privacidade.md, seção 4).

export const STEAM_FRIENDS_LOOKUP_SETTING = 'socialSteamFriendsLookup'; // 'true': pode procurar (vale só neste PC)
const SEEN_SETTING = 'socialFriendRequestsSeen';                      // Pedidos já avisados, para não avisar de novo ao reabrir
const LOOKUP_CACHE_MS = 5 * 60_000;
const OFF: SteamFriendsResult = { state: 'off', people: [] };

const requestText = (user: SocialUser) => `${user.name} te mandou um pedido de amizade`;

class FriendRequestsService {
  private incoming: FriendRequest[] = [];
  private cache?: { at: number; result: SteamFriendsResult };
  private listener: (event: FriendRequestsEvent) => void = () => {};
  private onFriendsChanged: () => void = () => {};

  setListener(listener: (event: FriendRequestsEvent) => void): void {
    this.listener = listener;
  }

  // Amizade nova: a consulta de fundo traz a lista de amigos já
  setFriendsChangedHook(hook: () => void): void {
    this.onFriendsChanged = hook;
  }

  lookupEnabled(): boolean {
    return db.getSettings()[STEAM_FRIENDS_LOOKUP_SETTING] === 'true';
  }

  async setLookup(enabled: boolean): Promise<SteamFriendsResult> {
    db.setSetting(STEAM_FRIENDS_LOOKUP_SETTING, String(enabled));
    this.cache = undefined;
    return enabled ? this.steamFriends(true) : OFF;
  }

  async steamFriends(force = false): Promise<SteamFriendsResult> {
    if (!socialService.isConnected() || !this.lookupEnabled()) return OFF;
    if (!force && this.cache && Date.now() - this.cache.at < LOOKUP_CACHE_MS) return this.cache.result;
    const ids = await readSteamFriendIds(socialService.accountSteamId());
    let result: SteamFriendsResult;
    if (!ids?.length) result = { state: 'no-steam', people: [] };
    else {
      const { people } = await socialService.api<{ people: SteamFriendSuggestion[] }>('POST', '/v1/friends/steam', { steamIds: ids });
      result = { state: 'ok', people: Array.isArray(people) ? people : [] };
    }
    this.cache = { at: Date.now(), result };
    return result;
  }

  async send(userId: string): Promise<FriendRequestResult> {
    const result = await socialService.api<FriendRequestResult>('POST', '/v1/friends/requests', { userId });
    this.cache = undefined;
    if (result.status === 'friends') this.befriended(userId);
    return result;
  }

  async accept(userId: string): Promise<SocialUser> {
    const { friend } = await socialService.api<{ friend: SocialUser }>('POST', `/v1/friends/requests/${userId}/accept`);
    this.befriended(userId);
    return friend;
  }

  // Recusa o pedido da pessoa ou desiste do seu: ninguém recebe aviso
  async decline(userId: string): Promise<void> {
    await socialService.api('DELETE', `/v1/friends/requests/${userId}`);
    this.cache = undefined;
    this.drop(userId);
  }

  async getIncoming(refresh = false): Promise<FriendRequest[]> {
    if (refresh && socialService.isConnected()) {
      const { incoming } = await socialService.api<{ incoming: FriendRequest[] }>('GET', '/v1/friends/requests');
      this.receive(incoming);
    }
    return this.incoming;
  }

  // Pedidos que chegaram pela consulta de fundo (/v1/me/poll, parte requests)
  receive(incoming: FriendRequest[] | undefined): void {
    if (!Array.isArray(incoming)) return;
    const seen = this.readSeen();
    const fresh = incoming.filter((r) => !seen.has(r.user.id));
    const changed = incoming.length !== this.incoming.length || incoming.some((r, i) => r.user.id !== this.incoming[i]?.user.id);
    this.incoming = incoming;
    db.setSetting(SEEN_SETTING, JSON.stringify(incoming.map((r) => r.user.id)));
    if (fresh.length) this.cache = undefined;
    const text = fresh.length === 0 ? '' : fresh.length === 1 ? requestText(fresh[0].user) : `${fresh.length} pedidos de amizade novos`;
    if (text) notify('Lazulium', text);
    if (changed || text) this.listener({ incoming, fresh: text ? [text] : [] });
  }

  // Saiu da conta: some tudo deste PC
  clear(): void {
    if (this.incoming.length === 0 && !db.getSettings()[SEEN_SETTING]) return;
    this.incoming = [];
    this.cache = undefined;
    db.setSetting(SEEN_SETTING, '');
    this.listener({ incoming: [], fresh: [] });
  }

  private befriended(userId: string): void {
    this.cache = undefined;
    this.drop(userId);
    this.onFriendsChanged();
  }

  private drop(userId: string): void {
    if (!this.incoming.some((r) => r.user.id === userId)) return;
    this.incoming = this.incoming.filter((r) => r.user.id !== userId);
    this.listener({ incoming: this.incoming, fresh: [] });
  }

  private readSeen(): Set<string> {
    try {
      const raw = JSON.parse(db.getSettings()[SEEN_SETTING] || '[]');
      return new Set(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : []);
    } catch {
      return new Set();
    }
  }
}

export const friendRequestsService = new FriendRequestsService();
