export type Platform = 'twitch' | 'kick' | 'youtube';
export type PaymentPlatform = Platform | 'crypto' | 'pix';
export type PaymentMethod = 'crypto' | 'pix';
export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';
export type Stablecoin = 'USDC' | 'USDT' | 'DAI' | 'BRLA';
export type CryptoNetwork = 'Polygon' | 'Base' | 'Arbitrum' | 'Solana';
export type AlertEventType = 'donation' | 'follow' | 'sub';
export type AnimationPreset =
  | 'coin-rain'
  | 'emerald-pulse'
  | 'confetti-burst'
  | 'cyber-slide'
  | 'trophy-pop';
export type SoundPreset =
  | 'ca-ching'
  | 'coin-chime'
  | 'airhorn'
  | 'bruh-bass'
  | 'fanfare'
  | 'cash-register'
  | 'custom-voice';
export type ModerationStatus = 'pending' | 'approved' | 'rejected' | 'played';
export type ChatRole = 'viewer' | 'subscriber' | 'vip' | 'mod' | 'streamer' | 'bot';
export type AnimatedStickerKey =
  | 'dancing-frog'
  | 'rocket-moon'
  | 'pixel-coins'
  | 'hype-train'
  | 'party-cat'
  | 'gg-fireworks';

export interface MemeItem {
  id: string;
  title: string;
  category: 'meme' | 'audio';
  imageUrl?: string;
  soundPreset: SoundPreset;
  minAmountUsd: number;
  enabled: boolean;
  usageCount: number;
}

export interface AnimatedGifItem {
  id: string;
  title: string;
  stickerKey: AnimatedStickerKey;
  customUrl?: string;
  minAmountUsd: number;
  enabled: boolean;
  usageCount: number;
}

export interface ModerationItem {
  id: string;
  type: AlertEventType;
  platform: PaymentPlatform;
  paymentMethod?: PaymentMethod;
  senderName: string;
  message: string;
  stablecoin?: Stablecoin;
  amountToken?: number;
  amountUsd?: number;
  amountBrl?: number;
  network?: CryptoNetwork;
  txHash?: string;
  pixEndToEndId?: string;
  memeId?: string;
  memeTitle?: string;
  memeImageUrl?: string;
  gifId?: string;
  gifTitle?: string;
  gifStickerKey?: AnimatedStickerKey;
  gifCustomUrl?: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  soundPreset: SoundPreset;
  animationPreset: AnimationPreset;
  status: ModerationStatus;
  createdAt: string;
  moderatedAt?: string;
}

export interface AlertRuleConfig {
  type: AlertEventType;
  label: string;
  enabled: boolean;
  animationPreset: AnimationPreset;
  soundPreset: SoundPreset;
  accentColor: string;
  durationMs: number;
  minAmountUsd: number;
  templateText: string;
  showMessage: boolean;
  ttsEnabled: boolean;
}

export interface ChatMessage {
  id: string;
  platform: Platform;
  username: string;
  displayName: string;
  role: ChatRole;
  message: string;
  timestamp: string;
  filtered: boolean;
  filterReason?: string;
  deleted?: boolean;
  timedOut?: boolean;
}

export interface SpamFilterConfig {
  enabled: boolean;
  blockLinks: boolean;
  allowedDomains: string[];
  blockCaps: boolean;
  capsThresholdPercent: number;
  blockRepeatedChars: boolean;
  blockedWords: string[];
  slowModeSeconds: number;
  autoHoldDonationsWithBlockedWords: boolean;
}

export interface BotCommand {
  id: string;
  trigger: string;
  response: string;
  cooldownSeconds: number;
  enabled: boolean;
  roleRequired: 'all' | 'subscriber' | 'mod';
  usageCount: number;
}

export interface PlatformChannelConfig {
  twitchHandle: string;
  kickHandle: string;
  youtubeChannelId: string;
  twitchConnected: boolean;
  kickConnected: boolean;
  youtubeConnected: boolean;
}

export interface WalletConfig {
  streamerName: string;
  streamerAvatarUrl: string;
  evmAddress: string;
  solanaAddress: string;
  acceptedCoins: Stablecoin[];
  acceptedNetworks: CryptoNetwork[];
  pixEnabled: boolean;
  pixKey: string;
  pixKeyType: PixKeyType;
  pixMerchantCity: string;
  minDonationUsd: number;
  autoApproveDonations: boolean;
  autoApproveVoiceNotes: boolean;
  allowViewerVoiceNotes: boolean;
  maxVoiceSeconds: number;
  streamlabsOverlayToken: string;
}

export interface PublicTipConfig {
  wallet: Pick<
    WalletConfig,
    | 'streamerName'
    | 'streamerAvatarUrl'
    | 'evmAddress'
    | 'solanaAddress'
    | 'acceptedCoins'
    | 'acceptedNetworks'
    | 'pixEnabled'
    | 'pixKey'
    | 'pixKeyType'
    | 'pixMerchantCity'
    | 'minDonationUsd'
    | 'allowViewerVoiceNotes'
    | 'maxVoiceSeconds'
  >;
  memes: MemeItem[];
  gifs: AnimatedGifItem[];
}

export interface StreamerAuthRecord {
  salt: string;
  passwordHash: string;
}

export interface PlatformStats {
  platform: Platform;
  viewersLive: number;
  peakViewers: number;
  messagesPerMin: number;
  followersToday: number;
  subsToday: number;
  donationsUsdToday: number;
  growthPercent: number;
}

export interface MonthlyReportRow {
  month: string;
  monthLabel: string;
  twitchFollowers: number;
  kickFollowers: number;
  youtubeSubscribers: number;
  totalSubs: number;
  donationsUsd: number;
  pixBrl?: number;
  stablecoinBreakdown: Record<Stablecoin, number>;
  avgConcurrentViewers: number;
  retentionRate: number;
}

export interface PendingPixDonation {
  paymentId: string;
  externalReference: string;
  senderName: string;
  message: string;
  amountBrl: number;
  amountUsd: number;
  memeId?: string;
  gifId?: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired';
  createdAt: string;
  paidAt?: string;
}

export interface AppState {
  wallet: WalletConfig;
  channels: PlatformChannelConfig;
  alertRules: Record<AlertEventType, AlertRuleConfig>;
  memes: MemeItem[];
  gifs: AnimatedGifItem[];
  moderationQueue: ModerationItem[];
  chatMessages: ChatMessage[];
  spamFilter: SpamFilterConfig;
  botCommands: BotCommand[];
  platformStats: PlatformStats[];
  monthlyReports: MonthlyReportRow[];
  pendingPixDonations: PendingPixDonation[];
  streamerAuth?: StreamerAuthRecord;
}

export type WsServerEvent =
  | { type: 'state:sync'; payload: Omit<AppState, 'streamerAuth'> }
  | { type: 'overlay:sync'; payload: { alertRules: Record<AlertEventType, AlertRuleConfig> } }
  | { type: 'moderation:queued'; payload: ModerationItem }
  | { type: 'moderation:updated'; payload: ModerationItem }
  | { type: 'alert:trigger'; payload: ModerationItem }
  | { type: 'chat:message'; payload: ChatMessage }
  | { type: 'chat:moderated'; payload: { id: string; action: 'delete' | 'timeout' } }
  | { type: 'stats:updated'; payload: PlatformStats[] };
