import { createHash, randomBytes } from 'crypto';
import { createReadStream } from 'fs';
import { extname, join } from 'path';
import { readFile, stat } from 'fs/promises';
import { Readable } from 'stream';
import { app, nativeImage, shell } from 'electron';
import { PlayerProfile, ProfileGame } from '@shared/types/profile';
import { profileService } from '../profile/profile.service';
import { maskShowcaseJournal } from '../profile/profile-journal';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { ActivityEvent } from '@shared/types/activity';
import { Game } from '@shared/types/game';
import {
  SocialActivity,
  FriendComparison,
  FriendLibraryGame,
  GameFriend,
  SocialFeedItem,
  SocialFriend,
  SocialFriendProfile,
  SocialInvite,
  SocialSettings,
  SocialStatus,
  SocialSummary,
  SocialUser,
  SocialBlockedUser,
  SocialMute
} from '@shared/types/social';
import { db } from '../../database/db';
import { needsPublicCoverLookup, publicCoverOf, STEAM_COVER, steamAppIdOf } from '../metadata/public-cover';
import { HttpError, describeError, httpRequest, statusError } from '../metadata/http';
import { getRecentActivity } from '../profile/activity.service';
import { parseEditionPrefs } from '@shared/utils/editions';
import { LibraryRow, buildLibraryRows, compareWithFriend, libraryKeysOf } from './library-rows';
import { showcaseGameIds } from './showcase-covers';
import { reviewImagesService } from '../profile/review-images.service';
import { ArtworkServerUnavailable, fetchIgdbArtwork } from '../metadata/igdb-artwork.service';
import { notify } from '../../app-shell';

// Conta Lazulium: entra com a Steam (verificado no servidor), manda a linha do tempo para os amigos
// e mostra o feed deles. Opcional: sem conta, nada sai do PC. Servidor em server/social.

const SOCIAL_SERVER_URL = 'https://lazulium-social.yungloof.workers.dev';
export const socialServerUrl = () => (process.env.LAZULIUM_SOCIAL_URL ?? SOCIAL_SERVER_URL).replace(/\/+$/, '');

export const SOCIAL_SETTING_KEYS = {
  token: 'socialToken',               // Cifrado pelo Windows (SECRET_SETTING_KEYS)
  profile: 'socialProfile',           // Usuário e escolhas de privacidade, para abrir sem internet
  lastPushAt: 'socialLastPushAt',
  lastSyncAt: 'socialLastSyncAt',
  showcaseHash: 'socialShowcaseHash',
  media: 'socialMedia',               // { avatar: { hash, url }, ... } das imagens já enviadas
  librarySent: 'socialLibrarySent',   // { at, rows: { titleKey: hash } } da biblioteca resumida já enviada
  notifications: 'socialNotifications', // Avisos de curtida e comentário já buscados (reactions.service)
  summarySent: 'socialSummarySent',   // { hash, at } do último resumo enviado: só manda de novo se mudar
  deletedActivities: 'socialDeletedActivities' // Ids de eventos apagados localmente aguardando remoção no servidor
} as const;
// Fora do token: o renderer pode ler e mudar
export const SOCIAL_NOTIFY_SETTING = 'socialNotifyPlaying';

const LOGIN_TIMEOUT_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
const SYNC_INTERVAL_MS = 10 * 60_000;
const SUMMARY_REFRESH_MS = 24 * 60 * 60_000;
const SYNC_DEBOUNCE_MS = 20_000;
// Biblioteca resumida: lotes que cabem no servidor e um envio completo por semana
const LIBRARY_BATCH_GAMES = 100;
const LIBRARY_BATCH_BYTES = 500_000;
const LIBRARY_BATCH_REMOVED = 500;
const LIBRARY_FULL_RESEND_MS = 7 * 24 * 60 * 60_000;
const GAME_FRIENDS_CACHE_MS = 60_000;
const NOW_PLAYING_KEEPALIVE_MS = 5 * 60_000;
const PUSH_OVERLAP_MS = 2 * 24 * 60 * 60 * 1000;  // "Jogou" é agrupado por dia e cresce: reenvia os últimos dias
const FIRST_PUSH_DAYS = 60;
const MAX_PUSH = 200;
const TOP_GAMES = 12;
const LOCAL_PROFILE_MEDIA = /^lazulium-media:\/\/profile\/((avatar|background|artwork)-[a-z0-9]+\.(png|jpe?g|webp|gif|webm|mp4))$/i;
const VIDEO_MIME: Record<string, string> = { '.webm': 'video/webm', '.mp4': 'video/mp4' };
const MAX_GIF_BYTES = 1_100_000;       // Até ~1,1 MB vai direto no banco do servidor; GIF maior e vídeo vão na VPS
const MAX_STORE_BYTES = 50 * 1024 * 1024;
const LARGE_UPLOAD_TIMEOUT_MS = 15 * 60_000;
const MEDIA_MAX_WIDTH = { avatar: 256, background: 1920, artwork: 1280 } as const;
type MediaKind = keyof typeof MEDIA_MAX_WIDTH;
const MAX_FRIEND_COVER_LOOKUPS = 30;   // Capas de jogos de amigos conferidas por vez
const MAX_COVER_LOOKUPS = 15;          // Capas padrão buscadas por sincronização (o resto vai nas próximas)
const MAX_SHOWCASE_COVER_LOOKUPS = 40; // Na vitrine: destaques e listas inteiras pedem mais de uma vez só

const SERVER_ERRORS: Record<string, string> = {
  invalid_code: 'Esse login expirou. Tente entrar de novo.',
  review_images_full: 'O espaço de imagens das resenhas na sua conta acabou.',
  invite_not_found: 'Código não encontrado ou vencido. Peça um novo.',
  own_invite: 'Esse código é seu. Mande para outra pessoa.',
  you_blocked: 'Você bloqueou essa pessoa. Desbloqueie em Amigos, em Bloqueados, para aceitar o convite.',
  invalid_until: 'Esse prazo não vale. Escolha outro.',
  invalid_name: 'O nome precisa ter pelo menos 2 letras.',
  rate_limited: 'Muitos pedidos seguidos. Espere um minuto e tente de novo.',
  not_found: 'Não encontrado. Talvez vocês não sejam mais amigos.',
  not_configured: 'O servidor da conta Lazulium ainda não está no ar.',
  call_cooldown: 'Você acabou de chamar. Espere uns segundos para chamar de novo.',
  call_limit: 'Chamadas demais em pouco tempo. Espere alguns minutos.',
  invalid_status: 'Status inválido.',
  empty_comment: 'Escreva alguma coisa antes de enviar.',
  comment_limit: 'Comentários demais em pouco tempo. Espere uns minutos.',
  like_limit: 'Curtidas demais em pouco tempo. Espere um minuto.',
  invalid_target: 'Não dá para reagir a isso.',
  invalid_title: 'Dê um nome para a lista.',
  not_friends: 'Só dá para convidar quem já é seu amigo na conta Lazulium.',
  too_many_lists: 'Você atingiu o limite de listas em grupo.',
  too_many_members: 'Essa lista já tem participantes demais.',
  list_full: 'Essa lista chegou ao limite de jogos.',
  invalid_game: 'Esse jogo não tem um nome válido para listas em grupo.',
  cannot_remove_owner: 'Quem criou a lista não pode sair dela; se quiser, apague a lista.',
  forbidden: 'Só quem criou a lista pode fazer essa alteração.',
  invalid_user: 'Essa pessoa não foi encontrada.',
  request_not_found: 'Esse pedido de amizade não vale mais. A pessoa pode ter desistido.',
  too_many_requests: 'Você tem pedidos de amizade demais esperando resposta. Espere alguns serem aceitos.',
  too_many_lookups: 'Você procurou os amigos da Steam muitas vezes nesta hora. Tente de novo mais tarde.'
};

const CALLBACK_PAGE = `<!doctype html><meta charset="utf-8"><title>Lazulium</title>
<body style="font-family:system-ui;background:#0b1020;color:#e2e8f0;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><h2>{TITLE}</h2><p>Você já pode fechar esta aba e voltar ao Lazulium.</p></div>`;

interface CachedProfile {
  user: SocialUser;
  settings: SocialSettings;
}

// Mesma regra do servidor (server/igdb-proxy normalizeTitle): o mesmo jogo em lojas diferentes vira a mesma chave
export function gameKeyOf(game: Pick<Game, 'platform' | 'platformGameId' | 'title'>): string | null {
  if (game.platform === 'steam' && game.platformGameId && /^\d{1,10}$/.test(game.platformGameId)) return `steam:${game.platformGameId}`;
  const normalized = game.title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 120);
  return normalized ? `t:${normalized}` : null;
}


class SocialService {
  private cancelLogin: (() => void) | undefined;
  private syncTimer: NodeJS.Timeout | undefined;
  private debounceTimer: NodeJS.Timeout | undefined;
  private keepAlive: NodeJS.Timeout | undefined;
  private syncing = false;
  private syncAgain = false;            // Mudou algo durante um envio: manda de novo quando ele terminar
  private syncError: string | undefined;
  private gifRefused = false;            // Servidor ainda sem GIF: não insiste a cada sincronização
  private storeUnavailable = false;      // Servidor ainda sem guarda de arquivos na VPS: não insiste na mesma sessão
  private playing: { gameId: string; since: string } | undefined;
  private listener: (status: SocialStatus) => void = () => {};
  private friendListener: (text: string) => void = () => {};
  private coverMisses = new Set<string>();
  private friendCovers = new Map<string, string | null>();
  private gameFriendsCache = new Map<string, { at: number; friends: GameFriend[] }>();
  private friendsPlaying: Map<string, string> | undefined;
  private friendsListeners: ((friends: SocialFriend[]) => void)[] = [];
  private sendNowPlaying: (() => void) | undefined;

  // Toda leitura da lista de amigos (status e chamadas usam para saber quem está on-line)
  onFriends(listener: (friends: SocialFriend[]) => void): void {
    this.friendsListeners.push(listener);
  }

  isConnected(): boolean {
    return !!this.token() && !!this.cached();
  }

  // Saiu do Invisível com jogo aberto: mostra o jogo de novo na hora
  refreshNowPlaying(): void {
    this.sendNowPlaying?.();
  }   // amigo -> jogo; undefined = ainda não leu (não avisa na primeira leitura)

  setFriendPlayingListener(listener: (text: string) => void): void {
    this.friendListener = listener;
  }

  private librarySyncHooks?: {
    schedule: () => void;
    sync: () => Promise<void>;
    clearLocal: () => void;
    enabled: () => boolean;
  };

  setLibrarySyncHooks(hooks: { schedule: () => void; sync: () => Promise<void>; clearLocal: () => void; enabled: () => boolean }): void {
    this.librarySyncHooks = hooks;
  }

  // Imagens das resenhas ficam no servidor só enquanto alguém vai vê-las: resenhas compartilhadas ou outro PC
  // sincronizado. Desligou as duas coisas: as que este PC mandou saem de lá.
  async uploadReviewImages(settings = this.cached()?.settings): Promise<void> {
    if (!this.isConnected() || !settings) return;
    const wanted = (settings.shareProfile && settings.shareReviews) || !!this.librarySyncHooks?.enabled();
    await reviewImagesService.syncServer(wanted).catch((err) => console.warn('[Social] Imagens das resenhas:', (err as Error).message));
  }

  setStatusListener(listener: (status: SocialStatus) => void): void {
    this.listener = listener;
  }

  init(): void {
    reviewImagesService.setRemote({
      accountId: () => (this.token() ? this.cached()?.user.id : undefined),
      serverOrigin: () => socialServerUrl(),
      list: async () => (await this.api<{ images: { id: string; url: string }[] }>('GET', '/v1/me/review-images')).images ?? [],
      put: async (id, base64) => (await this.api<{ url: string }>('PUT', `/v1/me/review-images/${id}`, { data: base64 })).url,
      remove: async (id) => void (await this.api('DELETE', `/v1/me/review-images/${id}`))
    });
    this.syncTimer = setInterval(() => void this.sync(), SYNC_INTERVAL_MS);
    this.syncTimer.unref();
    if (this.token()) setTimeout(() => void this.sync(), 20_000).unref();
  }

  private token(): string | undefined {
    return db.getSettings()[SOCIAL_SETTING_KEYS.token] || undefined;
  }

  private cached(): CachedProfile | undefined {
    try {
      const raw = db.getSettings()[SOCIAL_SETTING_KEYS.profile];
      return raw ? (JSON.parse(raw) as CachedProfile) : undefined;
    } catch {
      return undefined;
    }
  }

  // Id da Steam da própria conta (vem de /v1/me), para achar a lista de amigos dela no PC
  accountSteamId(): string | undefined {
    const id = (this.cached()?.user as (SocialUser & { steamId?: unknown }) | undefined)?.steamId;
    return typeof id === 'string' && /^7656\d{13}$/.test(id) ? id : undefined;
  }

  private saveProfile(profile: CachedProfile): void {
    db.setSetting(SOCIAL_SETTING_KEYS.profile, JSON.stringify(profile));
  }

  getStatus(): SocialStatus {
    const cached = this.cached();
    if (!this.token() || !cached) return { connected: false };
    return {
      connected: true,
      user: cached.user,
      settings: cached.settings,
      lastSyncAt: db.getSettings()[SOCIAL_SETTING_KEYS.lastSyncAt] || undefined,
      syncError: this.syncError
    };
  }

  private publish(): void {
    this.listener(this.getStatus());
  }

  private clearLocal(): void {
    for (const key of Object.values(SOCIAL_SETTING_KEYS)) db.setSetting(key, '');
    this.syncError = undefined;
    this.gifRefused = false;
    this.storeUnavailable = false;
    this.publish();
    this.librarySyncHooks?.clearLocal();
  }

  async apiRaw<T>(method: string, path: string, body?: unknown, auth = true): Promise<{ ok: boolean; status: number; data: (T & { error?: string }) | null }> {
    const token = this.token();
    if (auth && !token) throw new Error('Entre na conta Lazulium primeiro.');
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (auth) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res: Response;
    try {
      res = await httpRequest(`${socialServerUrl()}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        timeoutMs: REQUEST_TIMEOUT_MS,
        retries: method === 'GET' ? 1 : 0,
        service: 'o servidor do Lazulium'
      });
    } catch (err) {
      throw new Error(describeError(err));
    }
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (res.status === 401 && auth) {
      // Sessão vencida ou conta apagada em outro PC
      this.clearLocal();
      throw new Error('Sua sessão da conta Lazulium terminou. Entre de novo.');
    }
    return { ok: res.ok, status: res.status, data };
  }

  async api<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
    const { ok, status, data } = await this.apiRaw<T>(method, path, body, auth);
    if (!ok || !data) {
      const code = data?.error ?? '';
      throw new HttpError(SERVER_ERRORS[code] ?? `O servidor do Lazulium não respondeu como esperado (erro ${status}).`, 'status', status);
    }
    return data;
  }

  // ---------- Login ----------

  login(): Promise<SocialStatus> {
    this.cancelLogin?.();
    const state = randomBytes(24).toString('base64url');
    return new Promise((resolvePromise, rejectPromise) => {
      let server: Server | undefined;
      let timer: NodeJS.Timeout | undefined;
      const finish = (err: Error | null, status?: SocialStatus) => {
        clearTimeout(timer);
        server?.close();
        this.cancelLogin = undefined;
        if (err) rejectPromise(err);
        else resolvePromise(status!);
      };
      this.cancelLogin = () => finish(new Error('Login anterior cancelado.'));

      server = createServer(async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        if (url.pathname !== '/' || url.searchParams.get('state') !== state) {
          res.writeHead(404).end();
          return;
        }
        const page = (title: string) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(CALLBACK_PAGE.replace('{TITLE}', title));
        const error = url.searchParams.get('error');
        const code = url.searchParams.get('code');
        if (error || !code) {
          page(error === 'cancelled' ? 'Login cancelado' : 'Não foi possível confirmar o login');
          finish(new Error(error === 'cancelled' ? 'Login cancelado.' : 'A Steam não confirmou o login. Tente de novo.'));
          return;
        }
        try {
          const result = await this.api<{ token: string; user: SocialUser; settings: SocialSettings }>('POST', '/v1/auth/exchange', { code, state }, false);
          db.setSetting(SOCIAL_SETTING_KEYS.token, result.token);
          this.saveProfile({ user: result.user, settings: result.settings });
          db.setSetting(SOCIAL_SETTING_KEYS.lastPushAt, '');
          page('Conta Lazulium conectada');
          this.publish();
          finish(null, this.getStatus());
          void this.sync();
        } catch (err) {
          page('Não foi possível confirmar o login');
          finish(err as Error);
        }
      });
      server.on('error', (err) => finish(err));
      server.listen(0, '127.0.0.1', () => {
        const port = (server!.address() as AddressInfo).port;
        timer = setTimeout(() => finish(new Error('Tempo esgotado esperando o login na Steam.')), LOGIN_TIMEOUT_MS);
        const start = `${socialServerUrl()}/v1/auth/steam/start?${new URLSearchParams({ port: String(port), state })}`;
        shell.openExternal(start).catch((err) => finish(err));
      });
    });
  }

  async logout(): Promise<SocialStatus> {
    await this.api('POST', '/v1/auth/logout').catch(() => undefined);
    this.clearLocal();
    return this.getStatus();
  }

  async deleteAccount(): Promise<SocialStatus> {
    await this.api('DELETE', '/v1/me');
    this.clearLocal();
    return this.getStatus();
  }

  async updateAccount(changes: { name?: string | null; settings?: Partial<SocialSettings> }): Promise<SocialStatus> {
    const body: Record<string, unknown> = {};
    if (changes.name !== undefined) body.name = changes.name;
    if (changes.settings) body.settings = changes.settings;
    const result = await this.api<CachedProfile>('PATCH', '/v1/me', body);
    this.saveProfile({ user: result.user, settings: result.settings });
    // Vitrine desligada: o servidor apagou a biblioteca resumida; ao ligar de novo, vai tudo outra vez
    if (!result.settings.shareProfile) db.setSetting(SOCIAL_SETTING_KEYS.librarySent, '');
    this.publish();
    if (changes.settings) this.scheduleSync();
    return this.getStatus();
  }

  // ---------- Biblioteca resumida (página do jogo com os amigos) ----------

  // Manda só o que mudou desde o último envio, em lotes que cabem no servidor. Uma vez por semana manda tudo
  // de novo (reset), para consertar qualquer diferença (vitrine desligada e ligada em outro PC, por exemplo).
  private async pushLibrary(settings: SocialSettings): Promise<void> {
    const rows = buildLibraryRows(db.getGames(), parseEditionPrefs(db.getSettings()), (id) => db.getGameAchievements(id), settings, publicCoverOf, (id) =>
      reviewImagesService.publicUrl(id)
    );
    let sent: { at?: number; rows?: Record<string, string> } = {};
    try {
      sent = JSON.parse(db.getSettings()[SOCIAL_SETTING_KEYS.librarySent] || '{}');
    } catch {}
    const reset = !sent.rows || !sent.at || Date.now() - sent.at > LIBRARY_FULL_RESEND_MS;
    const previous = reset ? {} : sent.rows ?? {};
    const next: Record<string, string> = {};
    const changed: LibraryRow[] = [];
    for (const row of rows) {
      const hash = createHash('sha1').update(JSON.stringify(row)).digest('base64').slice(0, 16);
      next[row.titleKey] = hash;
      if (previous[row.titleKey] !== hash) changed.push(row);
    }
    const removed = Object.keys(previous).filter((key) => !(key in next));
    if (!reset && changed.length === 0 && removed.length === 0) return;

    // Lotes por quantidade e por tamanho (a lista de conquistas pesa)
    const batches: LibraryRow[][] = [[]];
    let size = 0;
    for (const row of changed) {
      const rowSize = JSON.stringify(row).length;
      const batch = batches[batches.length - 1];
      if (batch.length >= LIBRARY_BATCH_GAMES || (batch.length > 0 && size + rowSize > LIBRARY_BATCH_BYTES)) {
        batches.push([row]);
        size = rowSize;
      } else {
        batch.push(row);
        size += rowSize;
      }
    }
    for (let i = 0; i < Math.max(batches.length, Math.ceil(removed.length / LIBRARY_BATCH_REMOVED)); i++) {
      await this.api('POST', '/v1/me/library', {
        reset: reset && i === 0,
        games: batches[i] ?? [],
        removed: removed.slice(i * LIBRARY_BATCH_REMOVED, (i + 1) * LIBRARY_BATCH_REMOVED)
      });
    }
    db.setSetting(SOCIAL_SETTING_KEYS.librarySent, JSON.stringify({ at: reset ? Date.now() : sent.at, rows: next }));
  }

  // Amigos que jogaram este jogo (o card pode juntar várias lojas). Guarda por 1 min: a página do jogo e a lista
  // de conquistas pedem a mesma coisa
  async getGameFriends(gameIds: string[]): Promise<GameFriend[] | null> {
    if (!this.token() || !this.cached()) return null;
    const games = gameIds.map((id) => db.getGameById(id)).filter((g): g is Game => !!g);
    const keys = libraryKeysOf(games);
    if (keys.length === 0) return [];
    const cacheKey = keys.join('|');
    const cached = this.gameFriendsCache.get(cacheKey);
    if (cached && Date.now() - cached.at < GAME_FRIENDS_CACHE_MS) return cached.friends;
    const query = keys.map((key) => `key=${encodeURIComponent(key)}`).join('&');
    const { friends } = await this.api<{ friends: GameFriend[] }>('GET', `/v1/games/friends?${query}`);
    this.gameFriendsCache.set(cacheKey, { at: Date.now(), friends });
    if (this.gameFriendsCache.size > 50) this.gameFriendsCache.delete(this.gameFriendsCache.keys().next().value!);
    return friends;
  }

  async compareGames(friendId: string): Promise<FriendComparison> {
    if (!/^[0-9a-f-]{36}$/.test(friendId)) throw new Error('Amigo inválido.');
    const { games, hidden } = await this.api<{ games: FriendLibraryGame[]; hidden?: boolean }>('GET', `/v1/users/${friendId}/games`);
    if (hidden) return { common: [], friendGames: 0, hidden: true };
    const common = compareWithFriend(db.getGames(), parseEditionPrefs(db.getSettings()), (id) => db.getGameAchievements(id), games);
    return { common, friendGames: games.length };
  }

  // ---------- Amigos e feed ----------

  createInvite = () => this.api<SocialInvite>('POST', '/v1/friends/invite');

  async acceptInvite(code: string): Promise<SocialUser> {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 8) throw new Error('O código tem 8 letras e números.');
    return (await this.api<{ friend: SocialUser }>('POST', '/v1/friends/accept', { code: clean })).friend;
  }

  async removeFriend(friendId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/.test(friendId)) throw new Error('Amigo inválido.');
    await this.api('DELETE', `/v1/friends/${friendId}`);
  }

  // ---------- Dar um tempo ----------

  async muteFriend(friendId: string, until: string | null): Promise<SocialMute> {
    if (!/^[0-9a-f-]{36}$/.test(friendId)) throw new Error('Amigo inválido.');
    if (until !== null && Number.isNaN(Date.parse(until))) throw new Error('Esse prazo não vale. Escolha outro.');
    const { muted } = await this.api<{ muted: SocialMute }>('PUT', `/v1/friends/${friendId}/mute`, { until });
    await this.refreshFriends();
    return muted;
  }

  async unmuteFriend(friendId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/.test(friendId)) throw new Error('Amigo inválido.');
    await this.api('DELETE', `/v1/friends/${friendId}/mute`);
    await this.refreshFriends();
  }

  async blockUser(userId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error('Pessoa inválida.');
    await this.api('POST', `/v1/friends/${userId}/block`);
    await this.refreshFriends();
  }

  async unblockUser(userId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error('Pessoa inválida.');
    await this.api('DELETE', `/v1/friends/blocked/${userId}`);
  }

  getBlocked = async (): Promise<SocialBlockedUser[]> => (await this.api<{ blocked: SocialBlockedUser[] }>('GET', '/v1/friends/blocked')).blocked;

  // A lista nova vai para a tela e para o aviso de "começou a jogar" logo, sem esperar a próxima consulta
  private async refreshFriends(): Promise<void> {
    await this.receiveFriends((await this.api<{ friends: SocialFriend[] }>('GET', '/v1/friends')).friends).catch(() => undefined);
  }

  async getFriends(): Promise<SocialFriend[]> {
    const friends = (await this.api<{ friends: SocialFriend[] }>('GET', '/v1/friends')).friends;
    await this.publishFriends(friends);
    return friends;
  }

  // Lista que chegou pela consulta de fundo (poll.service): status, chamadas e "Fulano começou a jogar"
  async receiveFriends(friends: SocialFriend[]): Promise<void> {
    await this.publishFriends(friends);
    this.watchPlaying(friends);
  }

  // Rota antiga, para servidor sem a consulta única
  async pollFriends(): Promise<void> {
    if (!this.token()) {
      this.friendsPlaying = undefined;
      return;
    }
    await this.receiveFriends((await this.api<{ friends: SocialFriend[] }>('GET', '/v1/friends')).friends);
  }

  private async publishFriends(friends: SocialFriend[]): Promise<void> {
    for (const listener of this.friendsListeners) listener(friends);
    const playing = friends.flatMap((f) => (f.nowPlaying ? [f.nowPlaying] : []));
    await this.fillFriendCovers(playing.map((p) => ({ ...p, title: p.gameTitle })), playing);
  }

  async getFeed(before?: string): Promise<SocialFeedItem[]> {
    const query = new URLSearchParams({ limit: '30' });
    if (before && !Number.isNaN(Date.parse(before))) query.set('before', before);
    const items = (await this.api<{ items: SocialFeedItem[] }>('GET', `/v1/feed?${query}`)).items;
    await this.fillFriendCovers(items.map((i) => ({ ...i, title: i.gameTitle })), items);
    return items;
  }

  async getFriendProfile(friendId: string): Promise<SocialFriendProfile> {
    if (!/^[0-9a-f-]{36}$/.test(friendId)) throw new Error('Amigo inválido.');
    const profile = await this.api<SocialFriendProfile>('GET', `/v1/users/${friendId}`);
    await this.fillFriendCovers(profile.activities.map((a) => ({ ...a, title: a.gameTitle })), profile.activities);
    if (profile.summary) await this.fillFriendCovers(profile.summary.topGames);
    if (profile.nowPlaying) await this.fillFriendCovers([{ ...profile.nowPlaying, title: profile.nowPlaying.gameTitle }], [profile.nowPlaying]);
    return profile;
  }

  // Capa que não abre no PC de quem vê: o amigo mandou sem capa (versão antiga, capa só no PC dele) ou mandou
  // o endereço padrão da Steam, que lançamentos novos não têm. Usa a capa deste PC para o mesmo jogo, confere a
  // da Steam e, sem nada, a padrão do IGDB. Fica na memória enquanto o app está aberto.
  private async fillFriendCovers(items: { gameKey: string; title: string; coverUrl: string | null }[], targets: { coverUrl: string | null }[] = items): Promise<void> {
    const needsCheck = (i: { gameKey: string; coverUrl: string | null }) => {
      const appId = i.gameKey.match(/^steam:(\d+)$/)?.[1];
      return appId ? !i.coverUrl || i.coverUrl === STEAM_COVER(appId) : !i.coverUrl;
    };
    const pending = [...new Set(items.filter(needsCheck).map((i) => i.gameKey))].filter((key) => !this.friendCovers.has(key)).slice(0, MAX_FRIEND_COVER_LOOKUPS);
    if (pending.length) {
      const mine = new Map(db.getGames().map((g) => [gameKeyOf(g), g]));
      await Promise.all(
        pending.map(async (key) => {
          const appId = key.match(/^steam:(\d+)$/)?.[1];
          const own = mine.get(key);
          let cover: string | null = own ? (appId ? own.media?.publicCoverUrl ?? null : publicCoverOf(own)) : null;
          if (!cover && appId) {
            const head = await httpRequest(STEAM_COVER(appId), { method: 'HEAD', timeoutMs: REQUEST_TIMEOUT_MS }).catch(() => null);
            if (!head) return; // sem conexão: tenta de novo na próxima vez
            if (head.ok) cover = STEAM_COVER(appId);
          }
          if (!cover) {
            const title = items.find((i) => i.gameKey === key)!.title;
            try {
              cover = (await fetchIgdbArtwork({ title } as Game))?.cover ?? null;
            } catch {
              return;
            }
          }
          this.friendCovers.set(key, cover);
        })
      );
    }
    items.forEach((item, index) => {
      const cover = needsCheck(item) ? this.friendCovers.get(item.gameKey) : undefined;
      if (cover) targets[index].coverUrl = cover;
    });
  }

  // "Fulano começou a jogar X": compara quem está jogando agora com a leitura anterior.
  // A lista chega a cada 90 s pela consulta de fundo, que também mantém você On-line para os amigos.
  private watchPlaying(friends: SocialFriend[]): void {
    if (db.getSettings()[SOCIAL_NOTIFY_SETTING] === 'false') {
      this.friendsPlaying = undefined;
      return;
    }
    const current = new Map(friends.filter((f) => f.nowPlaying).map((f) => [f.id, f.nowPlaying!.gameKey]));
    if (this.friendsPlaying) {
      for (const friend of friends) {
        if (!friend.nowPlaying || friend.muted || this.friendsPlaying.get(friend.id) === friend.nowPlaying.gameKey) continue;
        const text = `${friend.name} começou a jogar ${friend.nowPlaying.gameTitle}`;
        notify('Lazulium', text);
        this.friendListener(text);
      }
    }
    this.friendsPlaying = current;
  }

  async ensurePublicCover(gameId: string): Promise<string | null> {
    await this.resolvePublicCovers([gameId]);
    const fresh = db.getGameById(gameId);
    return fresh ? publicCoverOf(fresh) : null;
  }

  // Jogo sem capa pública (capa escolhida no PC, emulador, avulso): procura a capa padrão no IGDB e guarda
  private async resolvePublicCovers(gameIds: string[], limit = MAX_COVER_LOOKUPS): Promise<void> {
    let lookups = 0;
    for (const id of new Set(gameIds)) {
      if (lookups >= limit) break;
      const game = db.getGameById(id);
      const appId = game ? steamAppIdOf(game) : undefined;
      if (!game || this.coverMisses.has(id) || !needsPublicCoverLookup(game)) continue;
      lookups++;
      try {
        let cover: string | undefined;
        // Steam: confere se o endereço padrão existe (lançamentos novos só têm endereços com código)
        if (appId) {
          const head = await httpRequest(STEAM_COVER(appId), { method: 'HEAD', timeoutMs: REQUEST_TIMEOUT_MS }).catch(() => null);
          if (head?.ok) cover = STEAM_COVER(appId);
          else if (!head) throw new ArtworkServerUnavailable('sem conexão');
        }
        cover ??= (await fetchIgdbArtwork(game))?.cover;
        const fresh = cover ? db.getGameById(id) : null;
        if (cover && fresh) db.upsertGame({ ...fresh, media: { ...fresh.media, publicCoverUrl: cover } });
        else this.coverMisses.add(id);
      } catch (err) {
        if (err instanceof ArtworkServerUnavailable) break;
        this.coverMisses.add(id);
      }
    }
  }

  // ---------- Envio ----------

  // Mudou algo (sessão terminou, Diário salvo): manda logo, mas agrupando mudanças seguidas
  scheduleSync(): void {
    if (!this.token()) return;
    this.librarySyncHooks?.schedule();
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => void this.sync(), SYNC_DEBOUNCE_MS);
    this.debounceTimer.unref();
  }

  private readDeletedActivities(): string[] {
    try {
      const parsed = JSON.parse(db.getSettings()[SOCIAL_SETTING_KEYS.deletedActivities] || '[]');
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 200) : [];
    } catch {
      return [];
    }
  }

  deleteActivities(ids: string[]): void {
    const clean = ids.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 200);
    if (clean.length === 0) return;
    const merged = [...new Set([...this.readDeletedActivities(), ...clean])].slice(-MAX_PUSH);
    db.setSetting(SOCIAL_SETTING_KEYS.deletedActivities, JSON.stringify(merged));
    this.scheduleSync();
  }

  private toWire(event: ActivityEvent, game: Game, settings: SocialSettings): SocialActivity | null {
    const gameKey = gameKeyOf(game);
    if (!gameKey) return null;
    if (event.kind === 'played' && !settings.sharePlaytime) return null;
    if ((event.kind === 'achievements' || event.kind === 'perfect') && !settings.shareAchievements) return null;
    if ((event.kind === 'rated' || event.kind === 'reviewed') && !settings.shareReviews) return null;
    return {
      id: event.id,
      kind: event.kind,
      gameKey,
      gameTitle: game.title,
      coverUrl: publicCoverOf(game),
      at: event.at,
      rating: event.rating,
      count: event.count,
      seconds: event.seconds,
      text: event.text?.slice(0, 2000)
    };
  }

  private topGames(): Game[] {
    return db
      .getGames()
      .filter((g) => !g.isHidden && (g.totalPlaytimeSeconds ?? 0) > 0)
      .sort((a, b) => (b.totalPlaytimeSeconds ?? 0) - (a.totalPlaytimeSeconds ?? 0))
      .slice(0, TOP_GAMES);
  }

  // Resumo do perfil só quando mudou (antes ia a cada 10 min); uma vez por dia vai de qualquer jeito
  private async pushSummary(settings: SocialSettings): Promise<void> {
    const body = JSON.stringify(this.buildSummary(settings));
    const hash = createHash('sha1').update(body).digest('hex');
    let sent: { hash?: string; at?: number } = {};
    try {
      sent = JSON.parse(db.getSettings()[SOCIAL_SETTING_KEYS.summarySent] || '{}');
    } catch {
      // Valor estragado: manda de novo
    }
    if (sent.hash === hash && typeof sent.at === 'number' && Date.now() - sent.at < SUMMARY_REFRESH_MS) return;
    await this.api('PUT', '/v1/me/summary', JSON.parse(body));
    db.setSetting(SOCIAL_SETTING_KEYS.summarySent, JSON.stringify({ hash, at: Date.now() }));
  }

  private buildSummary(settings: SocialSettings): SocialSummary {
    const games = db.getGames().filter((g) => !g.isHidden);
    let achievementsUnlocked = 0;
    let perfectGames = 0;
    for (const game of games) {
      const data = db.getGameAchievements(game.id);
      if (!data || data.total === 0 || data.source === 'lazulium') continue;
      achievementsUnlocked += data.unlocked;
      if (data.unlocked >= data.total) perfectGames++;
    }
    const top = this.topGames();
    return {
      totals: {
        games: games.length,
        playtimeSeconds: settings.sharePlaytime ? games.reduce((sum, g) => sum + (g.totalPlaytimeSeconds ?? 0), 0) : 0,
        achievementsUnlocked: settings.shareAchievements ? achievementsUnlocked : 0,
        perfectGames: settings.shareAchievements ? perfectGames : 0,
        finishedGames: games.filter((g) => g.log?.status === 'finished' || g.log?.status === 'completed').length
      },
      topGames: top.slice(0, TOP_GAMES).flatMap((g) => {
        const gameKey = gameKeyOf(g);
        return gameKey
          ? [{ gameKey, title: g.title, coverUrl: publicCoverOf(g), playtimeSeconds: settings.sharePlaytime ? g.totalPlaytimeSeconds ?? 0 : 0, rating: settings.shareReviews ? g.log?.rating ?? null : null }]
          : [];
      })
    };
  }

  async sync(): Promise<SocialStatus> {
    const cached = this.cached();
    if (!this.token() || !cached) return this.getStatus();
    if (this.syncing) {
      this.syncAgain = true;
      return this.getStatus();
    }
    this.syncing = true;
    try {
      // As escolhas podem ter mudado em outro PC
      const me = await this.api<CachedProfile>('GET', '/v1/me');
      this.saveProfile(me);
      const settings = me.settings;
      const pendingDeletes = this.readDeletedActivities();
      if (pendingDeletes.length) {
        await this.api('POST', '/v1/me/activities/delete', { ids: pendingDeletes });
        db.setSetting(SOCIAL_SETTING_KEYS.deletedActivities, '');
      }
      if (settings.shareActivity) {
        const deletedSet = new Set(pendingDeletes);
        const lastPush = Date.parse(db.getSettings()[SOCIAL_SETTING_KEYS.lastPushAt] || '');
        const since = Number.isNaN(lastPush) ? Date.now() - FIRST_PUSH_DAYS * 86_400_000 : lastPush - PUSH_OVERLAP_MS;
        const recent = getRecentActivity(MAX_PUSH).filter((e) => Date.parse(e.at) >= since && !deletedSet.has(e.id));
        await this.resolvePublicCovers(recent.map((e) => e.gameId));
        const games = new Map(db.getGames().map((g) => [g.id, g]));
        const events = recent
          .flatMap((e) => {
            const game = games.get(e.gameId);
            const wire = game ? this.toWire(e, game, settings) : null;
            return wire ? [wire] : [];
          });
        const startedAt = new Date().toISOString();
        if (events.length) await this.api('POST', '/v1/me/activities', { events });
        db.setSetting(SOCIAL_SETTING_KEYS.lastPushAt, startedAt);
      }
      await this.uploadReviewImages(settings);
      await this.librarySyncHooks?.sync().catch((err) => console.warn('[Social] Sincronização entre PCs:', (err as Error).message));
      if (settings.shareProfile) await this.pushShowcase(settings);
      // Servidor antigo ou falha passageira não estragam o resto do envio: tenta de novo na próxima
      if (settings.shareProfile) await this.pushLibrary(settings).catch((err) => console.warn('[Social] Biblioteca resumida:', (err as Error).message));
      else db.setSetting(SOCIAL_SETTING_KEYS.librarySent, '');
      await this.resolvePublicCovers(this.topGames().map((g) => g.id));
      await this.pushSummary(settings);
      db.setSetting(SOCIAL_SETTING_KEYS.lastSyncAt, new Date().toISOString());
      this.syncError = undefined;
    } catch (err) {
      this.syncError = (err as Error).message;
      console.warn('[Social] Falha ao sincronizar:', this.syncError);
    } finally {
      this.syncing = false;
      this.publish();
      if (this.syncAgain) {
        this.syncAgain = false;
        this.scheduleSync();
      }
    }
    return this.getStatus();
  }

  // ---------- Vitrine ----------

  private readMediaCache(): Partial<Record<MediaKind, { hash: string; url: string }>> {
    try {
      return JSON.parse(db.getSettings()[SOCIAL_SETTING_KEYS.media] || '{}');
    } catch {
      return {};
    }
  }

  private writeMediaCache(cache: Partial<Record<MediaKind, { hash: string; url: string }>>): void {
    db.setSetting(SOCIAL_SETTING_KEYS.media, JSON.stringify(cache));
  }

  private fileSha1(path: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const digest = createHash('sha1');
      const stream = createReadStream(path);
      stream.on('data', (chunk) => digest.update(chunk));
      stream.on('end', () => resolve(digest.digest('hex')));
      stream.on('error', reject);
    });
  }

  private allowedUploadUrl(uploadUrl: string): boolean {
    try {
      const target = new URL(uploadUrl);
      if (target.protocol === 'https:') return true;
      const apiHost = new URL(socialServerUrl()).hostname;
      const isLocal = (h: string) => h === '127.0.0.1' || h === 'localhost';
      return target.protocol === 'http:' && isLocal(target.hostname) && isLocal(apiHost);
    } catch {
      return false;
    }
  }

  private resolveLocalMedia(kind: MediaKind, localUrl: string | undefined): { path: string; ext: string } | undefined {
    const match = localUrl?.match(LOCAL_PROFILE_MEDIA);
    if (!match || match[2].toLowerCase() !== kind) return undefined;
    const file = match[1];
    return { path: join(app.getPath('userData'), 'profile', file), ext: extname(file).toLowerCase() };
  }

  private async uploadImageAsJpeg(kind: MediaKind, path: string): Promise<string | undefined> {
    let image = nativeImage.createFromPath(path);
    if (image.isEmpty()) return undefined;
    if (image.getSize().width > MEDIA_MAX_WIDTH[kind]) image = image.resize({ width: MEDIA_MAX_WIDTH[kind], quality: 'good' });
    return this.sendMedia(kind, 'image/jpeg', image.toJPEG(kind === 'avatar' ? 88 : 80));
  }

  private async uploadSmallGif(kind: MediaKind, path: string): Promise<string | undefined> {
    if (this.gifRefused) return undefined;
    const original = await readFile(path).catch(() => undefined);
    if (!original || original.length > MAX_GIF_BYTES) return undefined;
    try {
      return await this.sendMedia(kind, 'image/gif', original);
    } catch (err) {
      if (!(err instanceof HttpError && err.status === 400)) throw err;
      this.gifRefused = true;
      return undefined;
    }
  }

  // Imagem escolhida no perfil (arquivo do PC) -> versão reduzida em JPEG (ou GIF pequeno animado). Só reenvia quando muda.
  private async uploadProfileImage(kind: MediaKind, localUrl: string | undefined): Promise<string | undefined> {
    const media = this.resolveLocalMedia(kind, localUrl);
    if (!media || media.ext in VIDEO_MIME) return undefined;
    if (media.ext === '.gif') {
      const gif = await this.uploadSmallGif(kind, media.path);
      if (gif) return gif;
    }
    return this.uploadImageAsJpeg(kind, media.path);
  }

  // Fundo personalizado: até ~1,1 MB de GIF vai direto no servidor social; GIF maior e vídeo até 50 MB vão para a VPS com bilhete assinado.
  private async uploadProfileBackground(localUrl: string | undefined): Promise<{ imageUrl?: string; videoUrl?: string } | undefined> {
    const media = this.resolveLocalMedia('background', localUrl);
    if (!media) return undefined;
    const info = await stat(media.path).catch(() => undefined);
    if (!info?.isFile() || info.size <= 0) return undefined;

    const videoMime = VIDEO_MIME[media.ext];
    if (videoMime) {
      if (info.size > MAX_STORE_BYTES || this.storeUnavailable) return undefined;
      const hash = await this.fileSha1(media.path);
      const url = await this.sendLargeMedia('background', videoMime, media.path, info.size, hash);
      return url ? { videoUrl: url } : undefined;
    }

    if (media.ext === '.gif') {
      if (info.size <= MAX_GIF_BYTES) {
        const gif = await this.uploadSmallGif('background', media.path);
        if (gif) return { imageUrl: gif };
      } else if (info.size <= MAX_STORE_BYTES && !this.storeUnavailable) {
        const hash = await this.fileSha1(media.path);
        const url = await this.sendLargeMedia('background', 'image/gif', media.path, info.size, hash);
        if (url) return { imageUrl: url };
      }
    }

    const fallback = await this.uploadImageAsJpeg('background', media.path);
    return fallback ? { imageUrl: fallback } : undefined;
  }

  private async sendMedia(kind: MediaKind, mime: string, bytes: Buffer): Promise<string> {
    const hash = createHash('sha1').update(bytes).digest('hex');
    const cache = this.readMediaCache();
    if (cache[kind]?.hash === hash) return cache[kind]!.url;
    const { url } = await this.api<{ url: string }>('PUT', `/v1/me/media/${kind}`, { mime, data: bytes.toString('base64') });
    this.writeMediaCache({ ...this.readMediaCache(), [kind]: { hash, url } });
    return url;
  }

  private async sendLargeMedia(kind: 'background', mime: string, path: string, size: number, hash: string): Promise<string | undefined> {
    const cache = this.readMediaCache();
    if (cache[kind]?.hash === hash) return cache[kind]!.url;
    let ticket: { uploadUrl: string; ticket: string };
    try {
      ticket = await this.api<{ uploadUrl: string; ticket: string }>('POST', `/v1/me/media/${kind}/upload`, { mime, size });
    } catch (err) {
      if (err instanceof HttpError && (err.status === 501 || err.status === 404)) {
        this.storeUnavailable = true;
        return undefined;
      }
      if (err instanceof HttpError && (err.status === 413 || err.status === 400)) return undefined;
      throw err;
    }
    if (!ticket?.ticket || !this.allowedUploadUrl(ticket.uploadUrl)) {
      throw new Error('O servidor do Lazulium respondeu um endereço de mídia inválido.');
    }
    let res: Response;
    try {
      res = await httpRequest(ticket.uploadUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${ticket.ticket}`,
          'Content-Type': mime,
          'Content-Length': String(size),
          Accept: 'application/json'
        },
        body: Readable.toWeb(createReadStream(path)) as unknown as BodyInit,
        duplex: 'half',
        timeoutMs: LARGE_UPLOAD_TIMEOUT_MS,
        service: 'o servidor de mídia do Lazulium'
      });
    } catch (err) {
      throw new Error(describeError(err));
    }
    if (res.status === 413 || res.status === 507 || res.status === 400) {
      await res.body?.cancel().catch(() => undefined);
      return undefined;
    }
    const data = (await res.json().catch(() => null)) as { url?: string } | null;
    if (!res.ok || !data?.url || !this.allowedUploadUrl(data.url)) {
      throw statusError(res.status || 502, 'o servidor de mídia do Lazulium');
    }
    this.writeMediaCache({ ...this.readMediaCache(), [kind]: { hash, url: data.url } });
    return data.url;
  }

  private async clearMedia(kind: MediaKind): Promise<void> {
    const cache = this.readMediaCache();
    if (!cache[kind]) return;
    try {
      await this.api('DELETE', `/v1/me/media/${kind}`);
    } catch (err) {
      if (!(err instanceof HttpError && err.status === 404)) throw err;
    }
    delete cache[kind];
    this.writeMediaCache(cache);
  }

  // O mesmo perfil da página web, com as imagens escolhidas e as capas públicas dos jogos
  private async pushShowcase(settings: SocialSettings): Promise<void> {
    const built = await profileService.build();
    // Jogo de emulador, avulso ou com capa só no PC ainda sem capa pública: procura antes de montar,
    // primeiro os que aparecem logo na página (destaques, recentes, começo das listas)
    await this.resolvePublicCovers(showcaseGameIds(built, db.getGameLists(), db.getGames(), settings.shareReviews), MAX_SHOWCASE_COVER_LOOKUPS);
    const showcase: PlayerProfile = profileService.toExportable(built);
    const custom = built.custom;
    // Horas escondidas na vitrine também, se a pessoa desligou "Horas jogadas"
    const withHours = (g: ProfileGame): ProfileGame => (settings.sharePlaytime ? g : { ...g, playtimeSeconds: 0 });
    // Notas e resenhas só vão se a pessoa deixou essa chave ligada
    showcase.ratings = settings.shareReviews
      ? (showcase.ratings ?? []).map((r) => (settings.sharePlaytime ? r : { ...r, playtimeSeconds: 0 }))
      : [];
    showcase.journal = maskShowcaseJournal(showcase.journal, settings, (id) => {
      const game = db.getGameById(id);
      return (game && publicCoverOf(game)) || undefined;
    });
    if (!settings.sharePlaytime) {
      showcase.totals = { ...showcase.totals, playtimeSeconds: 0 };
      showcase.recentPlaytimeSeconds = 0;
    }
    for (const key of ['featuredGames', 'recentGames', 'mostPlayed', 'recentlyPlayed', 'favorites'] as const) {
      showcase[key] = showcase[key].map(withHours);
    }
    const web = { ...showcase.web };
    const avatar = await this.uploadProfileImage('avatar', custom.avatarUrl);
    if (avatar) showcase.avatarUrl = avatar;
    else await this.clearMedia('avatar');
    const background = custom.backgroundMode === 'file' ? await this.uploadProfileBackground(custom.backgroundUrl) : undefined;
    if (background) web.background = background;
    else await this.clearMedia('background');
    const artwork = await this.uploadProfileImage('artwork', custom.artworkUrl);
    if (artwork) web.showcaseArt = { title: custom.artworkCaption, imageUrl: artwork };
    else await this.clearMedia('artwork');
    showcase.web = web;
    showcase.generatedAt = '';
    const body = JSON.stringify(showcase);
    const hash = createHash('sha1').update(body).digest('hex');
    if (db.getSettings()[SOCIAL_SETTING_KEYS.showcaseHash] === hash) return;
    await this.api('PUT', '/v1/me/showcase', { ...showcase, generatedAt: new Date().toISOString() });
    db.setSetting(SOCIAL_SETTING_KEYS.showcaseHash, hash);
  }

  // Link de 30 minutos para ver a vitrine de um amigo; null quando ele escondeu ou ainda não enviou
  async getFriendShowcaseUrl(friendId: string): Promise<{ url: string | null; reason?: 'hidden' | 'not_sent' }> {
    if (!/^[0-9a-f-]{36}$/.test(friendId)) throw new Error('Amigo inválido.');
    const result = await this.api<{ url: string | null; reason?: 'hidden' | 'not_sent' }>('POST', `/v1/users/${friendId}/view`);
    // A moldura só abre a página de vitrine do próprio servidor social, nunca outro endereço que viesse na resposta
    const url = typeof result?.url === 'string' && result.url.startsWith(`${socialServerUrl()}/v1/view/`) && !/[\s"'<>\\]/.test(result.url) ? result.url : null;
    return { url, reason: url ? undefined : (result?.reason ?? 'not_sent') };
  }

  // ---------- Jogando agora ----------

  onGameStatus(gameId: string, running: boolean, startTime?: string): void {
    if (!this.token()) return;
    clearInterval(this.keepAlive);
    if (!running) {
      if (this.playing?.gameId === gameId) {
        this.playing = undefined;
        this.sendNowPlaying = undefined;
        void this.api('DELETE', '/v1/me/now-playing').catch(() => undefined);
      }
      this.scheduleSync();
      return;
    }
    const game = db.getGameById(gameId);
    const gameKey = game ? gameKeyOf(game) : null;
    if (!game || !gameKey || !this.cached()?.settings.shareNowPlaying) return;
    this.playing = { gameId, since: startTime ?? new Date().toISOString() };
    const send = () =>
      void this.api('PUT', '/v1/me/now-playing', { gameKey, gameTitle: game.title, coverUrl: publicCoverOf(db.getGameById(gameId) ?? game), since: this.playing?.since }).catch((err) =>
        console.warn('[Social] Jogando agora:', (err as Error).message)
      );
    this.sendNowPlaying = send;
    void this.resolvePublicCovers([gameId]).finally(send);
    this.keepAlive = setInterval(send, NOW_PLAYING_KEEPALIVE_MS);
    this.keepAlive.unref();
  }
}

export const socialService = new SocialService();
