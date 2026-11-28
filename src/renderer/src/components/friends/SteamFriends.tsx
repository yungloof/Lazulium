import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock, RefreshCw, UserPlus, X } from 'lucide-react';
import { SocialUser, SteamFriendsResult } from '@shared/types/social';
import { useFriendRequestsStore } from '../../stores/useFriendRequestsStore';
import { ipcErrorMessage } from '../../utils/ipcErrorMessage';
import { Button, Notice, Skeleton, focusRing } from '../ui';
import { Avatar } from './parts';

// Aba Amigos: pedidos de amizade esperando você e os amigos da Steam que já usam o Lazulium.
// Procurar os amigos da Steam só depois que a pessoa autoriza neste PC (a lista vai ao servidor para conferir e não fica lá).

const SHOWN = 6;
const LOOKUP_SETTING = 'socialSteamFriendsLookup';
const box = 'rounded-xl bg-surface-panel/70 border border-slate-800/80 p-3';
const title = 'flex items-center gap-1.5 px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400';

const PersonRow: React.FC<{ user: SocialUser; children: React.ReactNode }> = ({ user, children }) => (
  <li className="flex items-center gap-2.5 px-1.5 py-1.5">
    <Avatar user={user} size="sm" />
    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-100">{user.name}</span>
    <span className="flex flex-shrink-0 items-center gap-1">{children}</span>
  </li>
);

// Quem te mandou pedido: aceitar vira amizade na hora; recusar não avisa ninguém
export const FriendRequestsBox: React.FC<{ onFriendAdded: () => void }> = ({ onFriendAdded }) => {
  const incoming = useFriendRequestsStore((s) => s.incoming);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = async (userId: string, accept: boolean) => {
    setBusy(userId);
    setError(null);
    try {
      if (accept) await window.electronAPI?.socialAcceptFriendRequest(userId);
      else await window.electronAPI?.socialDeclineFriendRequest(userId);
      useFriendRequestsStore.getState().remove(userId);
      if (accept) onFriendAdded();
    } catch (err) {
      setError(ipcErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (incoming.length === 0) return null;
  return (
    <section className="rounded-xl bg-indigo-500/10 border border-indigo-400/25 p-3">
      <h3 className="flex items-center gap-1.5 px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-indigo-200">
        <UserPlus className="w-3.5 h-3.5" /> Pedidos de amizade <span className="tabular-nums">{incoming.length}</span>
      </h3>
      <ul>
        {incoming.map((r) => (
          <PersonRow key={r.user.id} user={r.user}>
            <Button variant="primary" icon={<Check className="w-3.5 h-3.5" />} loading={busy === r.user.id} disabled={busy !== null} onClick={() => void answer(r.user.id, true)}>
              Aceitar
            </Button>
            <Button variant="ghost" aria-label={`Recusar o pedido de ${r.user.name}`} title="Recusar" disabled={busy !== null} onClick={() => void answer(r.user.id, false)}>
              <X className="w-3.5 h-3.5" />
            </Button>
          </PersonRow>
        ))}
      </ul>
      {error && <Notice className="px-1 pt-1">{error}</Notice>}
    </section>
  );
};

// Amigos da Steam que usam o Lazulium, para adicionar sem código de convite
export const SteamFriendsBox: React.FC<{ friendIds: Set<string>; onFriendAdded: () => void }> = ({ friendIds, onFriendAdded }) => {
  const incoming = useFriendRequestsStore((s) => s.incoming);
  const [result, setResult] = useState<SteamFriendsResult | null>(null);
  const [declined, setDeclined] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      setResult((await window.electronAPI?.socialGetSteamFriends(force)) ?? null);
    } catch (err) {
      setError(ipcErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void window.electronAPI
      ?.getSettings()
      .then((s) => setDeclined(s[LOOKUP_SETTING] === 'false'))
      .catch(() => undefined);
    void load();
  }, [load]);

  // Pedido aceito de um lado ou do outro: a lista se refaz
  const incomingCount = incoming.length;
  useEffect(() => {
    if (result?.state === 'ok') void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingCount]);

  const setLookup = async (enabled: boolean) => {
    setLoading(true);
    setError(null);
    try {
      setResult((await window.electronAPI?.socialSetSteamFriendsLookup(enabled)) ?? null);
      setDeclined(!enabled);
    } catch (err) {
      setError(ipcErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const add = async (userId: string) => {
    setBusy(userId);
    setError(null);
    try {
      const sent = await window.electronAPI?.socialSendFriendRequest(userId);
      if (sent?.status === 'friends') {
        useFriendRequestsStore.getState().remove(userId);
        onFriendAdded();
      }
      setResult((prev) =>
        prev && {
          ...prev,
          people: sent?.status === 'friends' ? prev.people.filter((p) => p.id !== userId) : prev.people.map((p) => (p.id === userId ? { ...p, request: 'sent' as const } : p))
        }
      );
    } catch (err) {
      setError(ipcErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (userId: string) => {
    setBusy(userId);
    setError(null);
    try {
      await window.electronAPI?.socialDeclineFriendRequest(userId);
      setResult((prev) => prev && { ...prev, people: prev.people.map((p) => (p.id === userId ? { ...p, request: null } : p)) });
    } catch (err) {
      setError(ipcErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (result === null) return error ? <section className={box}><Notice className="px-1">{error}</Notice></section> : null;

  if (result.state === 'off') {
    if (declined) return null;
    return (
      <section className={`${box} space-y-2.5`}>
        <h3 className={title}>
          <UserPlus className="w-3.5 h-3.5" /> Amigos da Steam
        </h3>
        <p className="px-1 text-xs leading-relaxed text-slate-300">
          Veja quem da sua lista de amigos da Steam já usa o Lazulium e adicione sem código. A lista é conferida no servidor e não fica guardada lá.
        </p>
        <div className="flex flex-wrap items-center gap-2 px-1">
          <Button variant="primary" loading={loading} onClick={() => void setLookup(true)}>
            Mostrar meus amigos da Steam
          </Button>
          <Button variant="ghost" disabled={loading} onClick={() => void setLookup(false)}>
            Agora não
          </Button>
        </div>
        {error && <Notice className="px-1">{error}</Notice>}
      </section>
    );
  }

  // Quem já mandou pedido aparece em "Pedidos de amizade"; amigo novo some daqui antes da próxima conferida
  const incomingIds = new Set(incoming.map((r) => r.user.id));
  const people = result.people.filter((p) => !friendIds.has(p.id) && !incomingIds.has(p.id));
  const shown = showAll ? people : people.slice(0, SHOWN);

  return (
    <section className={box}>
      <div className="flex items-center gap-1">
        <h3 className={`${title} flex-1`}>
          <UserPlus className="w-3.5 h-3.5" /> Amigos da Steam {people.length > 0 && <span className="tabular-nums">{people.length}</span>}
        </h3>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={loading}
          aria-label="Procurar de novo"
          title="Procurar de novo"
          className={`mb-1 rounded-md p-1 text-slate-400 hover:text-white hover:bg-slate-800/60 disabled:opacity-50 ${focusRing}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {loading && people.length === 0 ? (
        <Skeleton className="h-10 w-full" />
      ) : result.state === 'no-steam' ? (
        <p className="px-1 py-1 text-xs text-slate-400">Não achei a lista de amigos da Steam neste PC. Entre na Steam com a mesma conta do Lazulium e procure de novo.</p>
      ) : people.length === 0 ? (
        <p className="px-1 py-1 text-xs text-slate-400">Nenhuma sugestão agora. Quando mais alguém da sua lista da Steam entrar no Lazulium, aparece aqui.</p>
      ) : (
        <ul>
          {shown.map((p) => (
            <PersonRow key={p.id} user={p}>
              {p.request === 'sent' ? (
                <>
                  <span className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="w-3 h-3" /> Pedido enviado
                  </span>
                  <Button variant="ghost" aria-label={`Cancelar o pedido para ${p.name}`} title="Cancelar pedido" disabled={busy !== null} onClick={() => void cancel(p.id)}>
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </>
              ) : (
                <Button icon={<UserPlus className="w-3.5 h-3.5" />} loading={busy === p.id} disabled={busy !== null} onClick={() => void add(p.id)}>
                  Adicionar
                </Button>
              )}
            </PersonRow>
          ))}
        </ul>
      )}
      {people.length > SHOWN && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className={`mt-1 ml-1 text-[11px] font-semibold text-indigo-300 hover:text-white rounded-sm px-1 ${focusRing}`}>
          {showAll ? 'Mostrar menos' : `Ver todos os ${people.length}`}
        </button>
      )}
      {error && <Notice className="px-1 pt-1">{error}</Notice>}
    </section>
  );
};
