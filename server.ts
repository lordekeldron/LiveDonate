import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { URL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { INITIAL_APP_STATE } from './src/shared/seedData.ts';
import {
  evaluateChatMessage,
  matchAndExecuteCommand,
  sanitizeCommandTrigger,
} from './src/shared/chatModeration.ts';
import {
  convertStablecoinToUsd,
  validateDonationPayload,
} from './src/shared/alertsAndAnalytics.ts';
import { registerPixRoutes } from './src/shared/pixRoutes.ts';
import type {
  AlertEventType,
  AlertRuleConfig,
  AnimatedGifItem,
  AppState,
  BotCommand,
  ChatMessage,
  ChatRole,
  CryptoNetwork,
  MemeItem,
  ModerationItem,
  PaymentMethod,
  Platform,
  PlatformChannelConfig,
  PublicTipConfig,
  SpamFilterConfig,
  Stablecoin,
  WalletConfig,
  WsServerEvent,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SESSION_SIGNING_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function loadState(): AppState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.wallet && parsed.alertRules && Array.isArray(parsed.memes)) {
        const mergedWallet: WalletConfig = {
          ...INITIAL_APP_STATE.wallet,
          ...parsed.wallet,
        };
        if (mergedWallet.evmAddress === '0x71C7656EC7ab88b098defB751B7401B5f6d8976F') {
          mergedWallet.evmAddress = '';
        }
        if (
          mergedWallet.solanaAddress === '8xKp9Q3mT7vW4yL2nR6bN8cZ5xP1fD9sA3hJ4kM2qY7u' ||
          mergedWallet.solanaAddress === '8xKp9Q3mV2tYwL4nZr1J6cBdE9aH5uF2wT7vM3kP9sQx'
        ) {
          mergedWallet.solanaAddress = '';
        }
        if (mergedWallet.streamerName === 'BrunoMouraLive') {
          mergedWallet.streamerName = 'MaitoManTV';
        }
        return {
          ...structuredClone(INITIAL_APP_STATE),
          ...parsed,
          wallet: mergedWallet,
          pendingPixDonations: Array.isArray(parsed.pendingPixDonations)
            ? parsed.pendingPixDonations
            : [],
        };
      }
    }
  } catch (err) {
    console.warn('Could not read persisted store.json, using initial seed data:', err);
  }
  return structuredClone(INITIAL_APP_STATE);
}

let state: AppState = loadState();
const commandLastUsed: Record<string, number> = {};
const revokedTokens = new Set<string>();

function persistState() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist store.json:', err);
  }
}

function sanitizeStateForStreamer(full: AppState): Omit<AppState, 'streamerAuth'> {
  const { streamerAuth: _hidden, ...safe } = full;
  return safe;
}

function getPublicTipConfig(): PublicTipConfig {
  return {
    wallet: {
      streamerName: state.wallet.streamerName,
      streamerAvatarUrl: state.wallet.streamerAvatarUrl,
      evmAddress: state.wallet.evmAddress,
      solanaAddress: state.wallet.solanaAddress,
      acceptedCoins: state.wallet.acceptedCoins,
      acceptedNetworks: state.wallet.acceptedNetworks,
      pixEnabled: state.wallet.pixEnabled,
      pixKey: state.wallet.pixKey,
      pixKeyType: state.wallet.pixKeyType,
      pixMerchantCity: state.wallet.pixMerchantCity,
      minDonationUsd: state.wallet.minDonationUsd,
      allowViewerVoiceNotes: state.wallet.allowViewerVoiceNotes,
      maxVoiceSeconds: state.wallet.maxVoiceSeconds,
    },
    memes: state.memes.filter((m) => m.enabled),
    gifs: state.gifs.filter((g) => g.enabled),
  };
}

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function generateTxHash(): string {
  return `0x${crypto.randomBytes(20).toString('hex')}`;
}

function generatePixEndToEndId(): string {
  return `E${Date.now()}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: 'streamer',
      exp: Date.now() + SESSION_TTL_MS,
      jti: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | undefined): boolean {
  if (!token || revokedTokens.has(token)) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (decoded.sub !== 'streamer') return false;
    if (!decoded.exp || decoded.exp < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

function extractBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function getAuthMeta() {
  const envConfigured = Boolean(process.env.STREAMER_ACCESS_PASSWORD?.trim());
  const claimed = envConfigured || Boolean(state.streamerAuth?.passwordHash);
  return {
    needsSetup: !claimed,
    envConfigured,
  };
}

function isAllowedImageUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/src/') ||
    trimmed.startsWith('/assets/')
  );
}

type TaggedSocket = WebSocket & { clientRole?: 'streamer' | 'overlay' };

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcastToStreamers(event: WsServerEvent) {
    const serialized = JSON.stringify(event);
    for (const client of wss.clients) {
      const tagged = client as TaggedSocket;
      if (tagged.readyState === WebSocket.OPEN && tagged.clientRole === 'streamer') {
        tagged.send(serialized);
      }
    }
  }

  function broadcastOverlayAlert(item: ModerationItem) {
    const alertPayload = JSON.stringify({
      type: 'alert:trigger',
      payload: item,
    } satisfies WsServerEvent);
    for (const client of wss.clients) {
      const tagged = client as TaggedSocket;
      if (tagged.readyState === WebSocket.OPEN) {
        tagged.send(alertPayload);
      }
    }
  }

  function broadcastOverlaySync() {
    const syncPayload = JSON.stringify({
      type: 'overlay:sync',
      payload: { alertRules: state.alertRules },
    } satisfies WsServerEvent);
    for (const client of wss.clients) {
      const tagged = client as TaggedSocket;
      if (tagged.readyState === WebSocket.OPEN && tagged.clientRole === 'overlay') {
        tagged.send(syncPayload);
      }
    }
  }

  wss.on('connection', (socket: TaggedSocket, req) => {
    try {
      const parsedUrl = new URL(req.url || '/ws', 'http://localhost');
      const role = parsedUrl.searchParams.get('role');
      const token = parsedUrl.searchParams.get('token') ?? '';

      if (role === 'overlay') {
        if (safeEqualText(token, state.wallet.streamlabsOverlayToken)) {
          socket.clientRole = 'overlay';
          const syncEvent: WsServerEvent = {
            type: 'overlay:sync',
            payload: { alertRules: state.alertRules },
          };
          socket.send(JSON.stringify(syncEvent));
          return;
        }
      } else if (role === 'streamer') {
        if (verifySessionToken(token)) {
          socket.clientRole = 'streamer';
          const syncEvent: WsServerEvent = {
            type: 'state:sync',
            payload: sanitizeStateForStreamer(state),
          };
          socket.send(JSON.stringify(syncEvent));
          return;
        }
      }
    } catch {
      // Invalid URL or params
    }
    socket.close(1008, 'Unauthorized');
  });

  // --- Authentication routes ---
  app.get('/api/auth/status', (req, res) => {
    const token = extractBearerToken(req);
    const meta = getAuthMeta();
    res.json({
      authenticated: verifySessionToken(token),
      needsSetup: meta.needsSetup,
      envConfigured: meta.envConfigured,
      streamerName: state.wallet.streamerName,
      streamerAvatarUrl: state.wallet.streamerAvatarUrl,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const meta = getAuthMeta();
    if (!meta.needsSetup) {
      res.status(409).json({ error: 'A senha do streamer já foi configurada.' });
      return;
    }

    const password = String((req.body as { password?: string }).password ?? '');
    if (password.length < 6) {
      res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
    state.streamerAuth = { salt, passwordHash };
    persistState();

    const token = createSessionToken();
    res.status(201).json({ token });
  });

  app.post('/api/auth/login', (req, res) => {
    const password = String((req.body as { password?: string }).password ?? '');
    const envPassword = process.env.STREAMER_ACCESS_PASSWORD?.trim();

    if (envPassword) {
      if (!safeEqualText(password, envPassword)) {
        res.status(401).json({ error: 'Senha incorreta.' });
        return;
      }
      res.json({ token: createSessionToken() });
      return;
    }

    if (!state.streamerAuth) {
      res.status(400).json({ error: 'Defina a senha inicial do streamer primeiro.' });
      return;
    }

    const candidateHash = crypto.scryptSync(password, state.streamerAuth.salt, 64).toString('hex');
    if (!safeEqualText(candidateHash, state.streamerAuth.passwordHash)) {
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }

    res.json({ token: createSessionToken() });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) revokedTokens.add(token);
    res.json({ ok: true });
  });

  function requireStreamerAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) {
    const token = extractBearerToken(req);
    if (!verifySessionToken(token)) {
      res.status(401).json({ error: 'Acesso restrito ao streamer. Faça login.' });
      return;
    }
    next();
  }

  // --- Public Viewer & StreamLabs Overlay routes ---
  app.get('/api/public/tip-config', (_req, res) => {
    res.json(getPublicTipConfig());
  });

  app.get('/api/public/overlay-state', (req, res) => {
    const token = String(req.query.token ?? '');
    if (!safeEqualText(token, state.wallet.streamlabsOverlayToken)) {
      res.status(401).json({ error: 'Token de overlay inválido.' });
      return;
    }
    res.json({ alertRules: state.alertRules });
  });

  // Public donation submission from /tip (Crypto Stablecoins OR Pix)
  app.post('/api/donations', (req, res) => {
    const body = req.body as {
      paymentMethod?: PaymentMethod;
      senderName?: string;
      message?: string;
      stablecoin?: Stablecoin;
      amountToken?: number;
      amountBrl?: number;
      network?: CryptoNetwork;
      txHash?: string;
      memeId?: string;
      gifId?: string;
      audioDataUrl?: string;
      audioDurationSec?: number;
    };

    const paymentMethod: PaymentMethod = body.paymentMethod === 'pix' ? 'pix' : 'crypto';
    const senderName = (body.senderName ?? '').trim();
    const message = (body.message ?? '').trim();
    const stablecoin = body.stablecoin ?? 'USDC';
    const amountToken = Number(body.amountToken ?? 0);
    const amountBrlInput = Number(body.amountBrl ?? 0);
    const network = body.network ?? 'Base';
    const hasVoiceAudio =
      typeof body.audioDataUrl === 'string' && body.audioDataUrl.startsWith('data:audio/');

    const validation = validateDonationPayload(
      {
        paymentMethod,
        senderName,
        message,
        stablecoin,
        amountToken,
        amountBrl: amountBrlInput,
        network,
        hasVoiceAudio,
      },
      state.wallet,
    );

    if (!validation.valid) {
      res.status(400).json({ error: validation.errors[0], errors: validation.errors });
      return;
    }

    if (paymentMethod === 'pix' && !state.wallet.pixKey.trim()) {
      res.status(400).json({ error: 'O streamer ainda não configurou uma Chave Pix.' });
      return;
    }

    if (paymentMethod === 'crypto') {
      const targetWallet =
        network === 'Solana' ? state.wallet.solanaAddress.trim() : state.wallet.evmAddress.trim();
      if (!targetWallet) {
        res.status(400).json({
          error: `O streamer ainda não configurou a carteira para a rede ${network}.`,
        });
        return;
      }
    }

    const meme = body.memeId
      ? state.memes.find((m) => m.id === body.memeId && m.enabled)
      : undefined;
    const gif = body.gifId
      ? state.gifs.find((g) => g.id === body.gifId && g.enabled)
      : undefined;

    if (meme && validation.amountUsd < meme.minAmountUsd) {
      res.status(400).json({
        error: `O meme "${meme.title}" exige doação mínima equivalente a $${meme.minAmountUsd.toFixed(2)} USD.`,
      });
      return;
    }

    if (gif && validation.amountUsd < gif.minAmountUsd) {
      res.status(400).json({
        error: `O GIF "${gif.title}" exige doação mínima equivalente a $${gif.minAmountUsd.toFixed(2)} USD.`,
      });
      return;
    }

    if (hasVoiceAudio && !state.wallet.allowViewerVoiceNotes) {
      res.status(400).json({ error: 'Envio de áudios de voz está desativado pelo streamer.' });
      return;
    }

    if (meme) meme.usageCount += 1;
    if (gif) gif.usageCount += 1;

    const filterCheck = message
      ? evaluateChatMessage(message, 'viewer', state.spamFilter)
      : { allowed: true };

    const holdByFilter =
      !filterCheck.allowed && state.spamFilter.autoHoldDonationsWithBlockedWords;
    const canAutoApprove =
      !holdByFilter &&
      (hasVoiceAudio ? state.wallet.autoApproveVoiceNotes : state.wallet.autoApproveDonations);

    const rule = state.alertRules.donation;
    const soundPreset = hasVoiceAudio ? 'custom-voice' : 'ca-ching';

    const item: ModerationItem = {
      id: generateId('mod'),
      type: 'donation',
      platform: paymentMethod === 'pix' ? 'pix' : 'crypto',
      paymentMethod,
      senderName,
      message: message || (hasVoiceAudio ? '(Mensagem de voz gravada pelo viewer)' : ''),
      stablecoin: paymentMethod === 'crypto' ? stablecoin : undefined,
      amountToken: paymentMethod === 'crypto' ? amountToken : undefined,
      amountUsd: validation.amountUsd,
      amountBrl: validation.amountBrl,
      network: paymentMethod === 'crypto' ? network : undefined,
      txHash: paymentMethod === 'crypto' ? body.txHash?.trim() || generateTxHash() : undefined,
      pixEndToEndId: paymentMethod === 'pix' ? generatePixEndToEndId() : undefined,
      memeId: meme?.id,
      memeTitle: meme?.title,
      memeImageUrl: meme?.imageUrl,
      gifId: gif?.id,
      gifTitle: gif?.title,
      gifStickerKey: gif?.stickerKey,
      gifCustomUrl: gif?.customUrl,
      audioDataUrl: hasVoiceAudio ? body.audioDataUrl : undefined,
      audioDurationSec: hasVoiceAudio ? Number(body.audioDurationSec ?? 5) : undefined,
      soundPreset,
      animationPreset: rule.animationPreset,
      status: canAutoApprove ? 'played' : 'pending',
      createdAt: new Date().toISOString(),
      moderatedAt: canAutoApprove ? new Date().toISOString() : undefined,
    };

    if (state.platformStats.length > 0) {
      state.platformStats[0].donationsUsdToday = Number(
        (state.platformStats[0].donationsUsdToday + validation.amountUsd).toFixed(2),
      );
    }
    const latestMonth = state.monthlyReports[state.monthlyReports.length - 1];
    if (latestMonth) {
      latestMonth.donationsUsd = Number(
        (latestMonth.donationsUsd + validation.amountUsd).toFixed(2),
      );
      if (paymentMethod === 'pix') {
        latestMonth.pixBrl = Number(((latestMonth.pixBrl ?? 0) + validation.amountBrl).toFixed(2));
      } else {
        latestMonth.stablecoinBreakdown[stablecoin] = Number(
          (latestMonth.stablecoinBreakdown[stablecoin] + validation.amountUsd).toFixed(2),
        );
      }
    }

    state.moderationQueue.unshift(item);
    persistState();

    broadcastToStreamers({ type: 'moderation:queued', payload: item });
    broadcastToStreamers({ type: 'stats:updated', payload: state.platformStats });

    if (canAutoApprove && rule.enabled) {
      broadcastOverlayAlert(item);
    }

    res.status(201).json({
      item,
      autoTriggered: Boolean(canAutoApprove && rule.enabled),
    });
  });

  // Optional Mercado Pago Pix routes (kept compatible)
  registerPixRoutes(app, {
    getState: () => state,
    persistState,
    broadcast: (event) => {
      if (event.type === 'alert:trigger') {
        broadcastOverlayAlert(event.payload);
      } else {
        broadcastToStreamers(event);
      }
    },
    generateId,
  });

  // --- Streamer-Only Protected Dashboard Routes ---
  app.get('/api/state', requireStreamerAuth, (_req, res) => {
    res.json(sanitizeStateForStreamer(state));
  });

  app.post('/api/events/trigger', requireStreamerAuth, (req, res) => {
    const body = req.body as {
      type?: AlertEventType;
      platform?: Platform;
      senderName?: string;
      message?: string;
      amountToken?: number;
      stablecoin?: Stablecoin;
    };

    const type: AlertEventType = body.type ?? 'follow';
    const platform: Platform = body.platform ?? 'twitch';
    const rule = state.alertRules[type];

    const sampleUsers: Record<Platform, string[]> = {
      twitch: ['LucasTwitch', 'Mavi_GG', 'KaioFPS', 'Bianca_Live'],
      kick: ['RafaKick', 'GabiStreams', 'ThalesWeb3', 'NandaKick'],
      youtube: ['PedroYT_BR', 'LeticiaPlay', 'BrunoClips', 'ViniLive'],
    };
    const list = sampleUsers[platform];
    const senderName = body.senderName?.trim() || list[Math.floor(Math.random() * list.length)];
    const stablecoin = body.stablecoin ?? 'USDC';
    const amountToken = body.amountToken ?? (type === 'donation' ? 10 : undefined);
    const amountUsd =
      type === 'donation' && amountToken
        ? convertStablecoinToUsd(stablecoin, amountToken)
        : undefined;

    const item: ModerationItem = {
      id: generateId('evt'),
      type,
      platform: type === 'donation' ? 'crypto' : platform,
      paymentMethod: type === 'donation' ? 'crypto' : undefined,
      senderName,
      message:
        body.message?.trim() ||
        (type === 'follow'
          ? 'Acabou de seguir o canal!'
          : type === 'sub'
            ? 'Assinatura renovada com hype!'
            : 'Teste de alerta com stablecoin no StreamLabs!'),
      stablecoin: type === 'donation' ? stablecoin : undefined,
      amountToken,
      amountUsd,
      network: type === 'donation' ? 'Base' : undefined,
      txHash: type === 'donation' ? generateTxHash() : undefined,
      soundPreset: type === 'donation' ? 'ca-ching' : rule.soundPreset,
      animationPreset: rule.animationPreset,
      status: 'played',
      createdAt: new Date().toISOString(),
      moderatedAt: new Date().toISOString(),
    };

    const stat = state.platformStats.find((s) => s.platform === platform);
    if (stat) {
      if (type === 'follow') stat.followersToday += 1;
      if (type === 'sub') stat.subsToday += 1;
      if (type === 'donation' && amountUsd) {
        stat.donationsUsdToday = Number((stat.donationsUsdToday + amountUsd).toFixed(2));
      }
    }

    state.moderationQueue.unshift(item);
    persistState();

    broadcastToStreamers({ type: 'moderation:queued', payload: item });
    broadcastToStreamers({ type: 'stats:updated', payload: state.platformStats });
    if (rule.enabled) {
      broadcastOverlayAlert(item);
    }

    res.status(201).json({ item });
  });

  app.post('/api/moderation/:id/action', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    const { action } = req.body as { action?: 'approve' | 'reject' | 'replay' };
    const item = state.moderationQueue.find((i) => i.id === id);

    if (!item) {
      res.status(404).json({ error: 'Item de moderação não encontrado.' });
      return;
    }

    if (action === 'reject') {
      item.status = 'rejected';
      item.moderatedAt = new Date().toISOString();
      persistState();
      broadcastToStreamers({ type: 'moderation:updated', payload: item });
      res.json({ item });
      return;
    }

    item.status = 'played';
    item.moderatedAt = new Date().toISOString();
    persistState();

    broadcastToStreamers({ type: 'moderation:updated', payload: item });
    broadcastOverlayAlert(item);
    res.json({ item });
  });

  app.post('/api/chat/send', requireStreamerAuth, (req, res) => {
    const body = req.body as {
      platform?: Platform;
      username?: string;
      role?: ChatRole;
      message?: string;
    };

    const platform: Platform = body.platform ?? 'twitch';
    const username = (body.username ?? '').trim() || 'ViewerLive';
    const role: ChatRole = body.role ?? 'viewer';
    const message = (body.message ?? '').trim();

    if (!message) {
      res.status(400).json({ error: 'Mensagem não pode ser vazia.' });
      return;
    }

    const filterEval = evaluateChatMessage(message, role, state.spamFilter);
    const chatMsg: ChatMessage = {
      id: generateId('chat'),
      platform,
      username,
      displayName: username,
      role,
      message,
      timestamp: new Date().toISOString(),
      filtered: !filterEval.allowed,
      filterReason: filterEval.reason,
      deleted: !filterEval.allowed,
    };

    state.chatMessages = [...state.chatMessages, chatMsg].slice(-200);
    const stat = state.platformStats.find((s) => s.platform === platform);
    if (stat) stat.messagesPerMin += 1;

    broadcastToStreamers({ type: 'chat:message', payload: chatMsg });
    broadcastToStreamers({ type: 'stats:updated', payload: state.platformStats });

    let botReply: ChatMessage | null = null;
    if (filterEval.allowed) {
      const origin = `${req.protocol}://${req.get('host')}`;
      const cmdResult = matchAndExecuteCommand(
        message,
        role,
        state.botCommands,
        {
          username,
          streamerName: state.wallet.streamerName,
          walletAddress: state.wallet.evmAddress || state.wallet.pixKey || `${origin}/tip`,
          tipUrl: `${origin}/tip`,
          twitchHandle: state.channels.twitchHandle,
          kickHandle: state.channels.kickHandle,
          youtubeChannelId: state.channels.youtubeChannelId,
        },
        commandLastUsed,
        Date.now(),
      );

      if (cmdResult.matched && cmdResult.reply && cmdResult.commandId) {
        commandLastUsed[cmdResult.commandId] = Date.now();
        const cmdObj = state.botCommands.find((c) => c.id === cmdResult.commandId);
        if (cmdObj) cmdObj.usageCount += 1;

        botReply = {
          id: generateId('bot'),
          platform,
          username: 'CriptoBot',
          displayName: 'CriptoBot',
          role: 'bot',
          message: cmdResult.reply,
          timestamp: new Date().toISOString(),
          filtered: false,
        };
        state.chatMessages = [...state.chatMessages, botReply].slice(-200);
        broadcastToStreamers({ type: 'chat:message', payload: botReply });
      }
    }

    persistState();
    res.status(201).json({
      message: chatMsg,
      botReply,
      filteredReason: filterEval.reason,
    });
  });

  app.post('/api/chat/:id/moderate', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    const { action } = req.body as { action?: 'delete' | 'timeout' };
    const msg = state.chatMessages.find((m) => m.id === id);

    if (!msg) {
      res.status(404).json({ error: 'Mensagem não encontrada.' });
      return;
    }

    const modAction = action === 'timeout' ? 'timeout' : 'delete';
    msg.deleted = true;
    if (modAction === 'timeout') {
      msg.timedOut = true;
      msg.filterReason = 'Timeout manual pelo moderador';
    } else {
      msg.filterReason = 'Removida pelo moderador';
    }

    persistState();
    broadcastToStreamers({ type: 'chat:moderated', payload: { id, action: modAction } });
    res.json({ message: msg });
  });

  app.put('/api/config/filters', requireStreamerAuth, (req, res) => {
    const next = req.body as Partial<SpamFilterConfig>;
    state.spamFilter = {
      ...state.spamFilter,
      ...next,
    };
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ spamFilter: state.spamFilter });
  });

  app.put('/api/config/channels', requireStreamerAuth, (req, res) => {
    const next = req.body as Partial<PlatformChannelConfig>;
    state.channels = {
      ...state.channels,
      ...next,
    };
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ channels: state.channels });
  });

  app.post('/api/commands', requireStreamerAuth, (req, res) => {
    const body = req.body as Partial<BotCommand>;
    const trigger = sanitizeCommandTrigger(body.trigger ?? '');
    const response = (body.response ?? '').trim();

    if (!trigger || trigger.length < 2) {
      res.status(400).json({ error: 'Gatilho do comando inválido (ex: !discord).' });
      return;
    }
    if (!response) {
      res.status(400).json({ error: 'Resposta do comando não pode ser vazia.' });
      return;
    }
    if (state.botCommands.some((c) => c.trigger.toLowerCase() === trigger)) {
      res.status(409).json({ error: `O comando ${trigger} já existe.` });
      return;
    }

    const newCmd: BotCommand = {
      id: generateId('cmd'),
      trigger,
      response,
      cooldownSeconds: Number(body.cooldownSeconds ?? 10),
      enabled: body.enabled ?? true,
      roleRequired: body.roleRequired ?? 'all',
      usageCount: 0,
    };

    state.botCommands.push(newCmd);
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.status(201).json({ command: newCmd });
  });

  app.put('/api/commands/:id', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    const cmd = state.botCommands.find((c) => c.id === id);
    if (!cmd) {
      res.status(404).json({ error: 'Comando não encontrado.' });
      return;
    }

    const body = req.body as Partial<BotCommand>;
    if (body.trigger !== undefined) cmd.trigger = sanitizeCommandTrigger(body.trigger);
    if (body.response !== undefined) cmd.response = body.response.trim();
    if (body.cooldownSeconds !== undefined) cmd.cooldownSeconds = Number(body.cooldownSeconds);
    if (body.enabled !== undefined) cmd.enabled = Boolean(body.enabled);
    if (body.roleRequired !== undefined) cmd.roleRequired = body.roleRequired;

    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ command: cmd });
  });

  app.delete('/api/commands/:id', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    state.botCommands = state.botCommands.filter((c) => c.id !== id);
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ ok: true });
  });

  app.put('/api/config/alerts', requireStreamerAuth, (req, res) => {
    const next = req.body as Record<AlertEventType, AlertRuleConfig>;
    state.alertRules = next;
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    broadcastOverlaySync();
    res.json({ alertRules: state.alertRules });
  });

  app.put('/api/config/wallet', requireStreamerAuth, (req, res) => {
    const next = req.body as Partial<WalletConfig>;
    if (next.streamerAvatarUrl !== undefined && !isAllowedImageUrl(next.streamerAvatarUrl)) {
      res.status(400).json({ error: 'Formato de foto de perfil inválido.' });
      return;
    }
    state.wallet = {
      ...state.wallet,
      ...next,
    };
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ wallet: state.wallet });
  });

  app.post('/api/catalog/memes', requireStreamerAuth, (req, res) => {
    const body = req.body as Partial<MemeItem>;
    const title = (body.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Título do meme/áudio obrigatório.' });
      return;
    }
    if (body.imageUrl && !isAllowedImageUrl(body.imageUrl)) {
      res.status(400).json({ error: 'URL de imagem inválida.' });
      return;
    }

    const item: MemeItem = {
      id: generateId('meme'),
      title,
      category: body.category ?? 'meme',
      imageUrl: body.imageUrl?.trim() || '/src/assets/images/meme_stonks_rocket_1796140414863.jpg',
      soundPreset: body.soundPreset ?? 'airhorn',
      minAmountUsd: Math.max(0.5, Number(body.minAmountUsd ?? 1)),
      enabled: body.enabled ?? true,
      usageCount: 0,
    };

    state.memes.push(item);
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.status(201).json({ item });
  });

  app.patch('/api/catalog/memes/:id', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    const item = state.memes.find((m) => m.id === id);
    if (!item) {
      res.status(404).json({ error: 'Meme não encontrado.' });
      return;
    }
    const patch = req.body as Partial<MemeItem>;
    if (patch.enabled !== undefined) item.enabled = Boolean(patch.enabled);
    if (patch.minAmountUsd !== undefined) item.minAmountUsd = Number(patch.minAmountUsd);
    if (patch.title !== undefined) item.title = patch.title.trim();

    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ item });
  });

  app.delete('/api/catalog/memes/:id', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    state.memes = state.memes.filter((m) => m.id !== id);
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ ok: true });
  });

  app.post('/api/catalog/gifs', requireStreamerAuth, (req, res) => {
    const body = req.body as Partial<AnimatedGifItem>;
    const title = (body.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Título do GIF obrigatório.' });
      return;
    }

    const item: AnimatedGifItem = {
      id: generateId('gif'),
      title,
      stickerKey: body.stickerKey ?? 'dancing-frog',
      customUrl: body.customUrl?.trim() || undefined,
      minAmountUsd: Math.max(0.5, Number(body.minAmountUsd ?? 1)),
      enabled: body.enabled ?? true,
      usageCount: 0,
    };

    state.gifs.push(item);
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.status(201).json({ item });
  });

  app.patch('/api/catalog/gifs/:id', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    const item = state.gifs.find((g) => g.id === id);
    if (!item) {
      res.status(404).json({ error: 'GIF não encontrado.' });
      return;
    }
    const patch = req.body as Partial<AnimatedGifItem>;
    if (patch.enabled !== undefined) item.enabled = Boolean(patch.enabled);
    if (patch.minAmountUsd !== undefined) item.minAmountUsd = Number(patch.minAmountUsd);

    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ item });
  });

  app.delete('/api/catalog/gifs/:id', requireStreamerAuth, (req, res) => {
    const { id } = req.params;
    state.gifs = state.gifs.filter((g) => g.id !== id);
    persistState();
    broadcastToStreamers({ type: 'state:sync', payload: sanitizeStateForStreamer(state) });
    res.json({ ok: true });
  });

  // Ensure unknown /api routes always return JSON rather than Vite HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota da API não encontrada.' });
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CriptoLive server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
