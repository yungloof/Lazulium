-- 3.5: pedidos de amizade para amigos da Steam. Rode uma vez, antes do deploy:
--   npx wrangler@latest d1 execute lazulium-social --remote --file=migrations/2026-11-friend-requests.sql
-- Pedido de amizade para quem é seu amigo na Steam (o app acha essas pessoas pela lista de amigos que a Steam
-- guarda no PC; a lista em si não fica no servidor). Os dois pedindo, ou o outro aceitando, vira amizade e o pedido some.
CREATE TABLE IF NOT EXISTS friend_requests (
  from_id     TEXT NOT NULL,
  to_id       TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS friend_requests_to ON friend_requests (to_id);

-- Quantas vezes a conta conferiu a lista de amigos da Steam na hora atual (o servidor não confere se os ids são
-- mesmo amigos de quem pergunta; o limite impede usar a busca para varrer contas). Só o número, sem os ids.
CREATE TABLE IF NOT EXISTS steam_lookups (
  user_id     TEXT PRIMARY KEY,
  hour        INTEGER NOT NULL,
  count       INTEGER NOT NULL
);
