import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Eye, Gamepad2, LogIn, RefreshCw, Rss, Shield, Ticket, UserPlus, Users } from 'lucide-react';
import { SocialActivity, SocialFeedItem, SocialFriend, SocialInvite } from '@shared/types/social';
import { indexGamesByKey, libraryTitleKey } from '@shared/utils/game-match';
import { friendPresence } from '@shared/utils/presence';
import { useSocial } from '../hooks/useSocial';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useUiStore } from '../stores/useUiStore';
import { openGame } from '../utils/gameActions';
import { ipcErrorMessage } from '../utils/ipcErrorMessage';
import { ActivityCard } from './friends/parts';
import { NotificationsBox } from './friends/Notifications';
import { FriendRequestsBox, SteamFriendsBox } from './friends/SteamFriends';
import { forgetReactions } from '../stores/useReactionsStore';
import { PresenceAvatar, PresenceLine } from './friends/presence';
import { BlockedBox, MutedBadge } from './friends/TakeABreak';
import { QuickCallButton } from './friends/CallButton';
import { PageHeader, emptyBox, pageClass } from './journal/PageLayout';
import { Button, EmptyState, Notice, SectionHeader, Skeleton, focusRing, inputClass, pillTabClass } from './ui';

type FeedFilter = 'all' | 'reviews' | 'finished' | 'achievements';

const FEED_FILTERS: { id: FeedFilter; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'reviews', label: 'Resenhas' },
  { id: 'finished', label: 'Zerados' },
  { id: 'achievements', label: 'Conquistas' }
];

const matchesFeedFilter = (item: SocialActivity, filter: FeedFilter): boolean => {
  if (filter === 'all') return true;
  if (filter === 'reviews') return item.kind === 'reviewed' || item.kind === 'rated';
  if (filter === 'finished') return item.kind === 'finished' || item.kind === 'completed' || item.kind === 'perfect';
  return item.kind === 'achievements' || item.kind === 'perfect';
};

const openFriend = (friendId: string) => useUiStore.getState().openFriend(friendId);
const openSettings = () => useUiStore.getState().openModal({ kind: 'settings' });

// Sem conta: explica o que é, o que vai para os amigos e como entrar
const Welcome: React.FC<{ onLogin: () => void; busy: boolean; error: string | null }> = ({ onLogin, busy, error }) => (
  <div className="max-w-3xl mx-auto px-8 pt-14 pb-14 animate-fade-in">
    <div className="rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/15 via-slate-900/60 to-slate-900/40 p-8">
      <span className="w-14 h-14 rounded-2xl bg-indigo-500/20 flex items-center justify-center">
        <Users className="w-7 h-7 text-indigo-200" />
      </span>
      <h1 className="mt-5 text-3xl text-white">Seus amigos no Lazulium</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        O que a turma está jogando agora, o que zerou, as conquistas e as notas, em qualquer loja, emulador ou jogo avulso.
      </p>
      <ul className="mt-5 grid sm:grid-cols-3 gap-3 text-sm">
        {[
          { icon: Rss, title: 'Feed', text: 'Jogou, zerou, fez 100%, deu nota.' },
          { icon: Gamepad2, title: 'Jogando agora', text: 'Quem está em jogo neste momento.' },
          { icon: Eye, title: 'Perfil', text: 'Horas, mais jogados e resenhas.' }
        ].map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-xl bg-slate-950/40 p-3.5">
            <Icon className="w-4 h-4 text-indigo-300" />
            <p className="mt-2 font-semibold text-slate-100">{title}</p>
            <p className="text-xs text-slate-400">{text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button variant="primary" size="lg" icon={<LogIn className="w-4 h-4" />} loading={busy} onClick={onLogin}>
          Entrar com a Steam
        </Button>
        <span className="text-xs text-slate-400">{busy ? 'Entre no navegador que abriu e volte para cá.' : 'Sem senha nova: a Steam só confirma quem é você.'}</span>
      </div>
      {error && <Notice className="mt-4">{error}</Notice>}
      <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-slate-400">
        <Shield className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-emerald-300" />
        Só seus amigos veem, e o que mostrar você escolhe em Configurações → Contas. E-mail, caminhos e arquivos do PC não vão. Dá para apagar a conta, com tudo dela, quando quiser.
      </p>
    </div>
  </div>
);

const InviteBox: React.FC<{ onFriendAdded: () => void }> = ({ onFriendAdded }) => {
  const [invite, setInvite] = useState<SocialInvite | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'accept' | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const create = async () => {
    setBusy('create');
    setMessage(null);
    try {
      setInvite((await window.electronAPI?.socialCreateInvite()) ?? null);
    } catch (err) {
      setMessage({ tone: 'error', text: ipcErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  };
  const copy = async () => {
    if (!invite) return;
    await navigator.clipboard.writeText(invite.code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const accept = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!code.trim()) return;
    setBusy('accept');
    setMessage(null);
    try {
      const friend = await window.electronAPI?.socialAcceptInvite(code);
      setCode('');
      setMessage({ tone: 'success', text: `${friend?.name ?? 'A pessoa'} agora está na sua lista de amigos.` });
      onFriendAdded();
    } catch (err) {
      setMessage({ tone: 'error', text: ipcErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-xl bg-surface-panel/70 border border-slate-800/80 p-4 space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <UserPlus className="w-4 h-4 text-indigo-300" /> Adicionar amigo
      </h3>
      {invite ? (
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded-lg bg-slate-950/60 border border-slate-700/80 px-3 py-2 text-center font-mono text-lg tracking-[0.25em] text-white">{invite.code}</code>
          <Button icon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} onClick={copy}>
            {copied ? 'Copiado' : 'Copiar'}
          </Button>
        </div>
      ) : (
        <Button icon={<Ticket className="w-3.5 h-3.5" />} loading={busy === 'create'} onClick={create} className="w-full">
          Gerar meu código de convite
        </Button>
      )}
      {invite && <p className="text-xs text-slate-400">Vale por 7 dias e para uma pessoa. Para chamar mais alguém, gere outro código depois que ela entrar.</p>}
      <form onSubmit={accept} className="flex items-center gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Código de um amigo"
          aria-label="Código de convite de um amigo"
          maxLength={12}
          className={`${inputClass} font-mono tracking-widest`}
        />
        <Button type="submit" variant="primary" loading={busy === 'accept'} disabled={!code.trim()}>
          Adicionar
        </Button>
      </form>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </section>
  );
};

const FriendRow: React.FC<{ friend: SocialFriend }> = ({ friend }) => {
  const presence = friendPresence(friend);
  return (
    <li className="flex items-center gap-1 pr-1.5">
      <button type="button" onClick={() => openFriend(friend.id)} className={`min-w-0 flex-1 flex items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-slate-800/50 ${focusRing}`}>
        <PresenceAvatar user={friend} status={presence} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <span className="truncate">{friend.name}</span>
            {friend.muted && <MutedBadge muted={friend.muted} className="flex-shrink-0" />}
          </span>
          <PresenceLine status={presence} nowPlaying={friend.nowPlaying} lastSeen={friend.lastSeenAt ? formatSeen(friend.lastSeenAt) : 'há tempo'} />
        </span>
      </button>
      {presence !== 'offline' && <QuickCallButton friendId={friend.id} friendName={friend.name} />}
    </li>
  );
};

function formatSeen(iso: string): string {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 15) return 'agora há pouco';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'ontem' : `há ${days} dias`;
}

// Aba Amigos: feed no meio, amigos e convite ao lado
export const FriendsPage: React.FC = () => {
  const social = useSocial();
  const connected = !!social.status?.connected;
  const [friends, setFriends] = useState<SocialFriend[] | null>(null);
  const [feed, setFeed] = useState<SocialFeedItem[] | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [error, setError] = useState<string | null>(null);
  const rawGames = useLibraryStore((s) => s.rawGames);
  const editionPrefs = useLibraryStore((s) => s.editionPrefs);
  const ownedByKey = useMemo(() => indexGamesByKey(rawGames, editionPrefs), [rawGames, editionPrefs]);
  const ownedFor = (item: SocialActivity) => {
    const tKey = libraryTitleKey(item.gameTitle);
    return (ownedByKey.get(item.gameKey) ?? (tKey ? ownedByKey.get(tKey) : undefined))?.game;
  };

  const load = useCallback(async () => {
    setError(null);
    forgetReactions();
    try {
      const [f, items] = await Promise.all([window.electronAPI?.socialGetFriends(), window.electronAPI?.socialGetFeed()]);
      setFriends(f ?? []);
      setFeed(items ?? []);
      setHasMore((items?.length ?? 0) >= 30);
    } catch (err) {
      setError(ipcErrorMessage(err));
      setFriends((prev) => prev ?? []);
      setFeed((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    if (!connected) return;
    void load();
    // "Jogando agora" muda sozinho: atualiza a cada minuto enquanto a aba está aberta
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [connected, load]);

  const loadMore = async () => {
    const last = feed?.[feed.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const more = (await window.electronAPI?.socialGetFeed(last.at)) ?? [];
      setFeed((prev) => [...(prev ?? []), ...more.filter((m) => !prev?.some((p) => p.id === m.id && p.user.id === m.user.id))]);
      setHasMore(more.length >= 30);
    } catch (err) {
      setError(ipcErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  if (!social.status) return <div className={pageClass}><Skeleton className="h-64 w-full" /></div>;
  if (!connected) return <Welcome onLogin={() => void social.login()} busy={social.busy === 'login'} error={social.error} />;

  const playing = friends?.filter((f) => f.nowPlaying) ?? [];
  const friendIds = new Set((friends ?? []).map((f) => f.id));
  const visibleFeed = feed ? feed.filter((item) => matchesFeedFilter(item, feedFilter)) : null;

  return (
    <div className={pageClass}>
      <PageHeader
        title="Amigos"
        subtitle="O que seus amigos andam jogando, em qualquer loja."
        actions={
          <>
            <Button icon={<RefreshCw className={`w-3.5 h-3.5 ${social.busy === 'sync' ? 'animate-spin' : ''}`} />} onClick={() => void social.sync().then(load)}>
              Atualizar
            </Button>
            <Button icon={<Shield className="w-3.5 h-3.5" />} onClick={openSettings}>
              Privacidade
            </Button>
          </>
        }
      />
      {(error || social.status.syncError) && <Notice>{error ?? `Não foi possível enviar suas atividades: ${social.status.syncError}`}</Notice>}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
        <section>
          <SectionHeader
            icon={Rss}
            title="Feed"
            actions={
              feed && feed.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filtrar feed">
                  {FEED_FILTERS.map((f) => (
                    <button key={f.id} type="button" onClick={() => setFeedFilter(f.id)} aria-pressed={feedFilter === f.id} className={pillTabClass(feedFilter === f.id)}>
                      {f.label}
                    </button>
                  ))}
                </div>
              ) : undefined
            }
          />
          {visibleFeed === null ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-24 w-full" />
              ))}
            </div>
          ) : feed!.length === 0 ? (
            <div className={emptyBox}>
              <EmptyState
                icon={Rss}
                title={friends?.length ? 'Nada no feed ainda' : 'Adicione seus amigos'}
                description={
                  friends?.length
                    ? 'Quando seus amigos jogarem, zerarem ou derem nota em algo, aparece aqui.'
                    : 'Adicione seus amigos da Steam que já usam o Lazulium, ou mande seu código de convite.'
                }
              />
            </div>
          ) : visibleFeed.length === 0 ? (
            <div className={emptyBox}>
              <EmptyState
                icon={Rss}
                compact
                title="Nada desse tipo nos itens carregados"
                description="Tente mostrar tudo ou carregue eventos mais antigos."
                actions={
                  <>
                    <Button onClick={() => setFeedFilter('all')}>Ver tudo</Button>
                    {hasMore && (
                      <Button variant="primary" loading={loadingMore} onClick={loadMore}>
                        Carregar mais antigos
                      </Button>
                    )}
                  </>
                }
              />
            </div>
          ) : (
            <div className="space-y-3">
              {visibleFeed.map((item) => {
                const owned = ownedFor(item);
                return (
                  <ActivityCard
                    key={`${item.user.id}|${item.id}`}
                    activity={item}
                    user={item.user}
                    onOpenUser={() => openFriend(item.user.id)}
                    onOpenGame={owned ? () => openGame(owned) : undefined}
                  />
                );
              })}
              {hasMore && (
                <div className="flex justify-center pt-1">
                  <Button loading={loadingMore} onClick={loadMore}>
                    Ver mais
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <FriendRequestsBox onFriendAdded={() => void load()} />
          <NotificationsBox />
          {playing.length > 0 && (
            <section className="rounded-xl bg-emerald-500/5 border border-emerald-400/20 p-3">
              <h3 className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-emerald-300">Jogando agora</h3>
              <ul>
                {playing.map((f) => (
                  <FriendRow key={f.id} friend={f} />
                ))}
              </ul>
            </section>
          )}
          <section className="rounded-xl bg-surface-panel/70 border border-slate-800/80 p-3">
            <h3 className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Amigos {friends ? <span className="tabular-nums text-slate-400">{friends.length}</span> : null}
            </h3>
            {friends === null ? (
              <Skeleton className="h-24 w-full" />
            ) : friends.length === 0 ? (
              <p className="px-1 py-2 text-xs text-slate-400">Ninguém ainda. Adicione amigos da Steam ou use o convite abaixo.</p>
            ) : (
              <ul>
                {friends.map((f) => (
                  <FriendRow key={f.id} friend={f} />
                ))}
              </ul>
            )}
          </section>
          <SteamFriendsBox friendIds={friendIds} onFriendAdded={() => void load()} />
          <InviteBox onFriendAdded={() => void load()} />
          <BlockedBox />
        </aside>
      </div>
    </div>
  );
};
