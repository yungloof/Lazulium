import { create } from 'zustand';
import { FriendRequest } from '@shared/types/social';

// Pedidos de amizade esperando a sua resposta: a caixa na aba Amigos e o número em cima dela
interface FriendRequestsState {
  incoming: FriendRequest[];
  setIncoming: (incoming: FriendRequest[]) => void;
  remove: (userId: string) => void;
}

export const useFriendRequestsStore = create<FriendRequestsState>((set) => ({
  incoming: [],
  setIncoming: (incoming) => set({ incoming }),
  remove: (userId) => set((s) => ({ incoming: s.incoming.filter((r) => r.user.id !== userId) }))
}));
