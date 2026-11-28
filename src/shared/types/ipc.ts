import { EmulatorConfig, Game, GameLog, GamePlatform, GameSearchResult, PlaytimeSession, GamePlayLength } from './game';
import { GameList, GameListInput } from './lists';
import { CategoryRule, GameCategory, SteamCollectionsImportResult } from './categories';
import { WishlistState } from './wishlist';
import { Achievement, GameAchievements } from './achievements';
import { AccountService, AccountsStatus, SteamLocalAccount } from './accounts';
import { GameScreenshots, Screenshot, ScreenshotTaken } from './screenshots';
import { ActivityEvent } from './activity';
import { JournalImportApplyResult, JournalImportItem, JournalImportOptions, JournalImportPreviewItem } from './journal-import';
import { SyncStatusState } from './sync';

export type CeremonyKind = 'achievement' | 'finished' | 'perfect';

export interface CeremonyEvent {
  id: string;
  kind: CeremonyKind;
  gameId: string;
  gameTitle: string;
  coverUrl?: string;
  achievementName?: string;
  achievementDescription?: string;
  achievementIconUrl?: string;
  extraCount?: number;
}
import {
  CallAnswer,
  CallEvent,
  CreateGroupListInput,
  FriendComparison,
  GroupList,
  ReactionSummary,
  ReactionTarget,
  ReactionThread,
  SocialNotifications,
  SocialNotificationsEvent,
  FriendRequest,
  FriendRequestResult,
  FriendRequestsEvent,
  SteamFriendsResult,
  GameFriend,
  IncomingCall,
  PresenceState,
  PresenceStatus,
  SocialFeedItem,
  SocialFriend,
  SocialFriendProfile,
  UpdateGroupListInput,
  SocialInvite,
  SocialSettings,
  SocialStatus,
  SocialUser,
  SocialBlockedUser,
  SocialMute
} from './social';
import { AchievementsSyncResult, OnThisDayMemory, PlayerProfile, YearReview, ProfileCustom, ProfileMediaKind, ProfileWebLink, ProfileWebStatus } from './profile';
import {
  BackupEvent,
  BackupOverview,
  BackupListResult,
  BackupRecord,
  DriveStatus,
  GameSaveConfig,
  RestoreResult,
  SaveLocationSuggestion
} from './cloudsync';

// Imagem escolhida para a resenha, antes de reduzir (a tela reduz e devolve com saveReviewImage)
export interface ReviewImageSource {
  fileName: string;
  mime: string;
  bytes: Uint8Array;
}

// Jogo registrado à mão no Diário (ex: console, ou jogado antes do Lazulium)
export interface JournalEntryInput {
  title: string;
  manualPlatform?: string;
  totalPlaytimeSeconds: number;
  log: GameLog;
  coverUrl?: string;                // Capa do catálogo, quando escolhido de lá
}

export interface ScanResult {
  added: number;
  updated: number;
  total: number;
  games: Game[];                    // A biblioteca inteira depois do scan
  warnings: string[];               // Falhas isoladas de scanners (não interrompem o scan), já em texto para o jogador
}

export type MediaAssetType = 'cover' | 'hero' | 'logo' | 'icon';

export interface SteamGridDBAsset {
  id: number;
  url: string;
  thumb: string;
  width: number;
  height: number;
  style?: string;
  author?: {
    name: string;
  };
}

export interface SteamGridDBGame {
  id: number;
  name: string;
  releaseYear?: number;
  verified?: boolean;
}

export interface FetchAssetsOptions {
  searchTitle?: string;             // Busca por outro título no SteamGridDB
  sgdbGameId?: number;              // ID explícito do jogo no SteamGridDB
}

export interface GameAssetsResult {
  sgdbGame: SteamGridDBGame | null;
  candidates: SteamGridDBGame[];    // Outros resultados da busca (para corrigir o match)
  grids: SteamGridDBAsset[];
  heroes: SteamGridDBAsset[];
  logos: SteamGridDBAsset[];
  icons: SteamGridDBAsset[];
  error?: string;
}

export interface ApiKeyTestResult {
  ok: boolean;
  message: string;
}

// 'launching': comando enviado, aguardando o processo do jogo aparecer
// 'running':   processo do jogo detectado, sessão contando tempo
// 'stopped':   jogo encerrado (ou nunca detectado, ver `error`)
export type GameLaunchState = 'launching' | 'running' | 'stopped';

// Ações do menu da bandeja do sistema executadas pelo renderer
export type TrayAction = 'scan';

export interface GameLaunchStatus {
  gameId: string;
  state: GameLaunchState;
  isRunning: boolean;
  pid?: number;
  startTime?: string;               // ISO timestamp da detecção do processo
  sessionSeconds?: number;          // Duração da sessão encerrada (0 se descartada por ser curta)
  idleSeconds?: number;             // Tempo ausente descontado da sessão
  game?: Game;                      // Registro atualizado (playtime) ao encerrar
  error?: string;
  cancelled?: boolean;              // Parar clicado antes de o jogo aparecer (nada a contar nem avisar)
}

// Contrato de window.electronAPI (exposto pelo preload). Erros chegam como Error com mensagem em português;
// o renderer tira o prefixo "Error invoking remote method" com ipcErrorMessage.
export interface UpdateStatus {
  checking: boolean;
  available: boolean;
  downloaded: boolean;
  checked?: boolean;
  supported?: boolean;
  version?: string;
  error?: string;
  progress?: number;                // 0 a 100 enquanto baixa
  manualDownload?: boolean;         // Versão portátil: não se atualiza sozinha, só avisa
  downloadUrl?: string;             // Página da versão nova (portátil)
}

export interface ElectronAPI {
  // Biblioteca & Scanners
  scanAllLibraries: () => Promise<ScanResult>;
  scanPlatform: (platform: GamePlatform) => Promise<ScanResult>;
  getGames: () => Promise<Game[]>;
  getGameById: (id: string) => Promise<Game | null>;
  addCustomGame: (game: Partial<Game>) => Promise<Game>;
  updateGame: (id: string, updates: Partial<Game>) => Promise<Game>;
  deleteGame: (id: string) => Promise<boolean>;
  toggleFavorite: (id: string) => Promise<boolean>;

  // Emuladores
  getEmulatorConfigs: () => Promise<EmulatorConfig[]>;
  saveEmulatorConfig: (config: EmulatorConfig) => Promise<EmulatorConfig[]>;
  detectEmulators: () => Promise<EmulatorConfig[]>;
  deleteEmulatorConfig: (emulatorId: string) => Promise<EmulatorConfig[]>;
  exportEmulatorPresets: () => Promise<string | null>;   // Caminho salvo, ou null se cancelou
  importEmulatorPresets: () => Promise<{ added: number; configs: EmulatorConfig[] } | null>;

  // Jogos Standalone / Pastas de PC
  getStandaloneDirectories: () => Promise<string[]>;
  saveStandaloneDirectories: (directories: string[]) => Promise<string[]>;

  // Execução & Playtime
  launchGame: (gameId: string) => Promise<boolean>;
  stopGame: (gameId: string) => Promise<boolean>;
  openGameFolder: (gameId: string) => Promise<void>;
  getGamePlayLength: (gameId: string) => Promise<GamePlayLength | null>;
  getPlaytimeSessions: (gameId: string) => Promise<PlaytimeSession[]>;
  setGameLog: (gameId: string, log: GameLog) => Promise<Game>;
  addJournalEntry: (entry: JournalEntryInput) => Promise<Game>;
  pickReviewImageFile: () => Promise<ReviewImageSource | null>;              // null: cancelou
  readReviewImageScreenshot: (gameId: string, screenshotId: string) => Promise<ReviewImageSource>;
  saveReviewImage: (bytes: Uint8Array) => Promise<{ id: string; url: string }>; // WebP (ou GIF pequeno) já reduzido
  previewJournalImport: (items: JournalImportItem[], options: JournalImportOptions) => Promise<JournalImportPreviewItem[]>;
  applyJournalImport: (items: JournalImportItem[], options: JournalImportOptions) => Promise<JournalImportApplyResult>;
  searchGameCatalog: (query: string) => Promise<GameSearchResult[]>;
  renameGame: (gameId: string, title: string | null) => Promise<Game>; // null volta ao nome original
  getWishlist: () => Promise<WishlistState>;
  syncWishlist: () => Promise<WishlistState>;
  addToWishlist: (appId: number, name: string) => Promise<WishlistState>;
  removeFromWishlist: (appId: number) => Promise<WishlistState>;
  setWishlistTarget: (appId: number, targetCents: number | null) => Promise<WishlistState>;
  openWishlistStore: (appId: number) => Promise<void>;
  openWishlistDeals: (appId: number) => Promise<void>;
  getBackupOverview: () => Promise<BackupOverview>;
  runBackupSweep: () => Promise<BackupOverview>;
  setAutoBackup: (enabled: boolean) => Promise<BackupOverview>;
  exportLaunchScript: (gameId: string) => Promise<string | null>; // Caminho do .bat salvo, ou null se cancelou
  getGameLists: () => Promise<GameList[]>;
  saveGameList: (input: GameListInput) => Promise<GameList>;
  deleteGameList: (id: string) => Promise<void>;
  // Categorias da biblioteca: toda mudança devolve a lista inteira, já na ordem
  getGameCategories: () => Promise<GameCategory[]>;
  createGameCategory: (name: string, gameIds?: string[], rule?: CategoryRule) => Promise<GameCategory[]>;
  renameGameCategory: (id: string, name: string) => Promise<GameCategory[]>;
  updateGameCategoryRule: (id: string, rule: CategoryRule) => Promise<GameCategory[]>;
  deleteGameCategory: (id: string) => Promise<GameCategory[]>;
  reorderGameCategories: (ids: string[]) => Promise<GameCategory[]>;
  setGameCategoryGames: (id: string, gameIds: string[], member: boolean) => Promise<GameCategory[]>;
  importSteamCollections: () => Promise<SteamCollectionsImportResult>;
  exportJournal: () => Promise<string | null>;                 // Caminho salvo (null se cancelado)
  setPlaytime: (gameId: string, totalSeconds: number, lastPlayedOn?: string) => Promise<Game>;   // Ajuste manual (não-Steam)
  onGameStatusChanged: (callback: (status: GameLaunchStatus) => void) => () => void;

  // Metadados & SteamGridDB
  fetchGameAssets: (gameId: string, options?: FetchAssetsOptions) => Promise<GameAssetsResult>;
  applyGameAsset: (gameId: string, assetType: MediaAssetType, assetUrl: string) => Promise<Game>;
  testSteamGridDbKey: (apiKey: string) => Promise<ApiKeyTestResult>;
  fetchMissingArtwork: () => Promise<number>;                 // Quantidade de jogos enfileirados
  fetchGameMetadata: (gameId: string) => Promise<Game | null>;
  reportBrokenArtwork: (gameId: string, assetType: MediaAssetType) => Promise<void>;
  onGameUpdated: (callback: (game: Game) => void) => () => void;

  // Conquistas
  getAchievements: (gameId: string) => Promise<GameAchievements | null>;
  syncAchievements: (gameId: string) => Promise<GameAchievements>;
  setManualAchievement: (gameId: string, achievementId: string, unlocked: boolean) => Promise<GameAchievements>;
  addCustomAchievement: (gameId: string, name: string, description: string) => Promise<GameAchievements>;
  removeCustomAchievement: (gameId: string, achievementId: string) => Promise<GameAchievements>;
  setAchievementList: (gameId: string, useMilestones: boolean) => Promise<GameAchievements | null>;
  onAchievementsUpdated: (callback: (gameId: string) => void) => () => void;
  onCeremonyEvent: (callback: (event: CeremonyEvent) => void) => () => void;
  testSteamCredentials: (apiKey: string, steamId: string) => Promise<ApiKeyTestResult>;
  testRetroAchievementsCredentials: (username: string, apiKey: string) => Promise<ApiKeyTestResult>;

  // Backup de Saves & Google Drive
  getDriveStatus: () => Promise<DriveStatus>;
  connectDrive: () => Promise<DriveStatus>;                   // Abre o navegador para o OAuth
  disconnectDrive: () => Promise<DriveStatus>;
  getSaveConfig: (gameId: string) => Promise<GameSaveConfig | null>;
  setSaveConfig: (gameId: string, config: GameSaveConfig) => Promise<GameSaveConfig>;
  detectSaveLocations: (gameId: string) => Promise<SaveLocationSuggestion[]>;
  backupSaves: (gameId: string) => Promise<BackupRecord>;
  listSaveBackups: (gameId: string) => Promise<BackupListResult>;
  restoreSaveBackup: (gameId: string, backupId: string) => Promise<RestoreResult>;
  onBackupEvent: (callback: (event: BackupEvent) => void) => () => void;
  retryDriveUploads: () => Promise<number>;                    // Reenvia backups cujo upload falhou

  // Capturas de tela
  listScreenshots: (gameId: string) => Promise<Screenshot[]>;
  importScreenshots: (gameId: string) => Promise<number>;     // Abre o seletor de imagens; retorna quantas entraram
  deleteScreenshot: (gameId: string, screenshotId: string) => Promise<void>;
  listScreenshotsByGame: () => Promise<GameScreenshots[]>;
  showScreenshotInFolder: (gameId: string, screenshotId: string) => Promise<void>;
  moveScreenshots: (fromGameId: string, screenshotIds: string[], toGameId: string) => Promise<void>;
  takeScreenshot: (gameId: string) => Promise<ScreenshotTaken>;
  copyScreenshot: (gameId: string, screenshotId: string) => Promise<void>;
  onScreenshotTaken: (callback: (result: ScreenshotTaken) => void) => () => void;
  getScreenshotHotkey: () => Promise<string>;
  setScreenshotHotkey: (key: string) => Promise<{ ok: boolean }>;

  // Perfil do jogador
  getPlayerProfile: () => Promise<PlayerProfile>;
  getRecentActivity: (limit?: number) => Promise<ActivityEvent[]>; // Linha do tempo (base do feed de amigos da 2.0)
  getOnThisDayMemories: () => Promise<OnThisDayMemory[]>;
  getYearReview: (year?: number) => Promise<YearReview>;
  saveYearReviewImage: (dataUrl: string, year: number) => Promise<string | null>; // Salva o cartão PNG só no PC
  saveShareCardImage: (dataUrl: string, gameTitle: string) => Promise<string | null>; // Salva o cartão do jogo em PNG só no PC
  getShareCardCover: (gameIds: string | string[]) => Promise<string | null>; // Traz a capa como data URL segura para o canvas
  syncAllAchievements: () => Promise<AchievementsSyncResult>;
  saveProfileCustom: (custom: ProfileCustom) => Promise<ProfileCustom>;
  pickProfileMedia: (kind: ProfileMediaKind) => Promise<string | null>; // URL do arquivo copiado (null se cancelado)
  getProfileWebStatus: () => Promise<ProfileWebStatus>;
  publishProfileWeb: (repoUrl: string) => Promise<ProfileWebStatus>;
  disconnectProfileWeb: () => Promise<ProfileWebStatus>;
  openProfileWebLink: (link: ProfileWebLink) => Promise<void>;
  exportPlayerProfile: () => Promise<string | null>;           // Caminho salvo (null se cancelado)

  // Contas (login sem chave de API)
  getAccountsStatus: () => Promise<AccountsStatus>;
  listLocalSteamAccounts: () => Promise<SteamLocalAccount[]>;
  useLocalSteamAccount: (steamId: string) => Promise<AccountsStatus>;
  loginSteam: () => Promise<AccountsStatus>;                  // OpenID no navegador do sistema
  loginSteamGridDb: () => Promise<AccountsStatus>;            // Janela de login; captura a chave sozinho
  loginRetroAchievements: (username: string) => Promise<AccountsStatus>;
  loginEpic: () => Promise<AccountsStatus>;
  importEpicPlaytime: () => Promise<{ updated: number; matched: number; added: number }>;
  loginGoogle: () => Promise<AccountsStatus>;
  logoutAccount: (service: AccountService) => Promise<AccountsStatus>;

  // Configurações
  getSettings: () => Promise<Record<string, string>>;
  setSetting: (key: string, value: string) => Promise<void>;

  // Janela e Sistema
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  selectFile: (filters?: { name: string; extensions: string[] }[]) => Promise<string | null>;
  selectDirectory: () => Promise<string | null>;
  rendererReady: () => Promise<void>;                          // Ouvintes registrados: libera ações pendentes da bandeja
  onTrayAction: (callback: (action: TrayAction) => void) => () => void;
  notifyNetworkOnline: () => Promise<void>;                    // Conexão voltou: refaz envios ao Drive e buscas de artes pendentes
  getAppInfo: () => Promise<{ version: string; logsDir: string }>;
  openLogsFolder: () => Promise<void>;                         // Para o usuário enviar o lazulium.log quando algo der errado

  // Atualizador automático
  checkForUpdates: () => Promise<UpdateStatus>;
  getUpdateStatus: () => Promise<UpdateStatus>;
  quitAndInstallUpdate: () => Promise<void>;
  onUpdateReady: (callback: (info: { version: string }) => void) => () => void;
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void;

  // Conta Lazulium: amigos, jogando agora e feed (opcional)
  getSocialStatus: () => Promise<SocialStatus>;
  onSocialStatus: (callback: (status: SocialStatus) => void) => () => void;
  onFriendPlaying: (callback: (text: string) => void) => () => void; // "Fulano começou a jogar X"
  socialLogin: () => Promise<SocialStatus>;
  socialLogout: () => Promise<SocialStatus>;
  socialDeleteAccount: () => Promise<SocialStatus>;
  socialUpdate: (changes: { name?: string | null; settings?: Partial<SocialSettings> }) => Promise<SocialStatus>;
  socialSync: () => Promise<SocialStatus>;
  socialCreateInvite: () => Promise<SocialInvite>;
  socialAcceptInvite: (code: string) => Promise<SocialUser>;
  socialGetFriends: () => Promise<SocialFriend[]>;
  socialRemoveFriend: (friendId: string) => Promise<void>;
  // "Dar um tempo": silenciar (until = data ISO; null = até desfazer) e bloquear
  socialMuteFriend: (friendId: string, until: string | null) => Promise<SocialMute>;
  socialUnmuteFriend: (friendId: string) => Promise<void>;
  socialBlockUser: (userId: string) => Promise<void>;
  socialUnblockUser: (userId: string) => Promise<void>;
  socialGetBlocked: () => Promise<SocialBlockedUser[]>;
  socialGetFeed: (before?: string) => Promise<SocialFeedItem[]>;
  socialGetFriendProfile: (friendId: string) => Promise<SocialFriendProfile>;
  socialGetFriendShowcaseUrl: (friendId: string) => Promise<{ url: string | null; reason?: 'hidden' | 'not_sent' }>;
  // Status (como no Discord): durationMs null = até mudar
  socialGetPresence: () => Promise<PresenceState>;
  socialSetPresence: (status: PresenceStatus, durationMs: number | null) => Promise<PresenceState>;
  onPresenceChanged: (callback: (state: PresenceState) => void) => () => void;
  // Chamar pra call
  socialCallFriend: (friendId: string) => Promise<{ id: string; createdAt: string }>;
  socialAnswerCall: (callId: string, answer: CallAnswer) => Promise<void>;
  socialGetPendingCalls: () => Promise<IncomingCall[]>;
  socialCancelCall: (callId: string) => Promise<void>;     // Quem chamou desliga
  socialForgetCall: (callId: string) => Promise<void>;     // Quem recebeu fecha o aviso sem responder
  socialTestCall: () => Promise<void>;
  onCallEvent: (callback: (event: CallEvent) => void) => () => void;
  // Página do jogo: amigos que jogaram (ids de todas as lojas do card); null = sem conta Lazulium
  socialGetGameFriends: (gameIds: string[]) => Promise<GameFriend[] | null>;
  // Aba Comparar: jogos em comum com o amigo
  socialCompareGames: (friendId: string) => Promise<FriendComparison>;
  // Curtidas e comentários em resenhas e listas (as chaves vêm de reactionKey)
  socialGetReactions: (targets: ReactionTarget[]) => Promise<Record<string, ReactionSummary>>;
  socialGetReactionThread: (target: ReactionTarget) => Promise<ReactionThread>;
  socialSetLike: (target: ReactionTarget, like: boolean) => Promise<ReactionSummary>;
  socialAddComment: (target: ReactionTarget, text: string) => Promise<ReactionThread>;
  socialDeleteComment: (commentId: string) => Promise<ReactionThread>;
  // Avisos de curtida e comentário
  socialGetNotifications: () => Promise<SocialNotifications>;
  socialMarkNotificationsRead: () => Promise<SocialNotifications>;
  onSocialNotifications: (callback: (event: SocialNotificationsEvent) => void) => () => void;
  // Amigos da Steam que usam o Lazulium (state 'off' até autorizar procurar neste PC) e pedidos de amizade
  socialGetSteamFriends: (force?: boolean) => Promise<SteamFriendsResult>;
  socialSetSteamFriendsLookup: (enabled: boolean) => Promise<SteamFriendsResult>;
  socialGetFriendRequests: (refresh?: boolean) => Promise<FriendRequest[]>;
  socialSendFriendRequest: (userId: string) => Promise<FriendRequestResult>;
  socialAcceptFriendRequest: (userId: string) => Promise<SocialUser>;
  socialDeclineFriendRequest: (userId: string) => Promise<void>;
  onFriendRequests: (callback: (event: FriendRequestsEvent) => void) => () => void;
  // Listas em grupo
  socialGetGroupLists: () => Promise<GroupList[]>;
  socialGetGroupList: (listId: string) => Promise<GroupList>;
  socialCreateGroupList: (input: CreateGroupListInput) => Promise<GroupList>;
  socialUpdateGroupList: (listId: string, input: UpdateGroupListInput) => Promise<GroupList>;
  socialDeleteGroupList: (listId: string) => Promise<void>;
  socialAddGroupListMember: (listId: string, userId: string) => Promise<GroupList>;
  socialRemoveGroupListMember: (listId: string, userId: string) => Promise<{ left: boolean; list: GroupList | null }>;
  socialAddGroupListGame: (listId: string, gameId: string) => Promise<GroupList>;
  socialRemoveGroupListGame: (listId: string, titleKey: string) => Promise<GroupList>;
  socialReorderGroupListGames: (listId: string, titleKeys: string[]) => Promise<GroupList>;
  // Sincronização opcional entre PCs (Diário, favoritos, listas e categorias)
  socialSyncLibraryGet: () => Promise<SyncStatusState>;
  socialSyncLibrarySet: (enabled: boolean) => Promise<SyncStatusState>;
  socialSyncLibraryNow: () => Promise<SyncStatusState>;
  socialSyncLibraryClearCloud: () => Promise<SyncStatusState>;
  onSocialSyncLibraryStatus: (callback: (status: SyncStatusState) => void) => () => void;
  onLibrarySyncApplied: (callback: () => void) => () => void;

  // Integração de atalhos da Steam (adicionar jogos que não são da Steam à Steam)
  addSteamShortcut: (gameId: string) => Promise<{ ok: boolean; appId?: number; error?: string }>;
  removeSteamShortcut: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
