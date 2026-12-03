import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
  Platform,
  PlatformChannelConfig,
  SpamFilterConfig,
  Stablecoin,
  WalletConfig,
  WsServerEvent,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function loadState(): AppState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.wallet && parsed.alertRules && Array.isArray(parsed.memes)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not read persisted store.json, using initial seed data:', err);
  }
  return structuredClone(INITIAL_APP_STATE);
}

let state: AppState = loadState();
const commandLastUsed: Record<string, number> = {};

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

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function generateTxHash(): string {
  return `0x${crypto.randomBytes(20).toString('hex')}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcast(event: WsServerEvent) {
    const serialized = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  wss.on('connection', (socket) => {
    const syncEvent: WsServerEvent = { type: 'state:sync', payload: state };
    socket.send(JSON.stringify(syncEvent));
  });

  // Health & full state
  app.get('/api/state', (_req, res) => {
    res.json(state);
  });

  // Submit stablecoin donation from viewer /tip page
  app.post('/api/donations', (req, res) => {
    const body = req.body as {
      senderName?: string;
      message?: string;
      stablecoin?: Stablecoin;
      amountToken?: number;
      network?: CryptoNetwork;
      txHash?: string;
      memeId?: string;
      gifId?: string;
      audioDataUrl?: string;
      audioDurationSec?: number;
    };

    const senderName = (body.senderName ?? '').trim();
    const message = (body.message ?? '').trim();
    const stablecoin = body.stablecoin ?? 'USDC';
    const amountToken = Number(body.amountToken ?? 0);
    const network = body.network ?? 'Base';
    const hasVoiceAudio =
      typeof body.audioDataUrl === 'string' && body.audioDataUrl.startsWith('data:audio/');

    const validation = validateDonationPayload(
      {
        senderName,
        message,
        stablecoin,
        amountToken,
        network,
        hasVoiceAudio,
      },
      state.wallet,
    );

    if (!validation.valid) {
      res.status(400).json({ error: validation.errors[0], errors: validation.errors });
      return;
    }

    if (hasVoiceAudio && !state.wallet.allowViewerVoiceNotes) {
      res.status(400).json({ error: 'Mensagens de voz estão desativadas pelo streamer.' });
      return;
    }

    const meme = body.memeId ? state.memes.find((m) => m.id === body.memeId && m.enabled) : undefined;
    const gif = body.gifId ? state.gifs.find((g) => g.id === body.gifId && g.enabled) : undefined;

    if (meme && validation.amountUsd < meme.minAmountUsd) {
      res.status(400).json({
        error: `O meme "${meme.title}" exige valor mínimo de $${meme.minAmountUsd.toFixed(2)} USD.`,
      });
      return;
    }
    if (gif && validation.amountUsd < gif.minAmountUsd) {
      res.status(400).json({
        error: `O GIF "${gif.title}" exige valor mínimo de $${gif.minAmountUsd.toFixed(2)} USD.`,
      });
      return;
    }

    const filterCheck = message
      ? evaluateChatMessage(message, 'viewer', state.spamFilter)
      : { allowed: true };

    const holdByFilter = !filterCheck.allowed && state.spamFilter.autoHoldDonationsWithBlockedWords;
    const canAutoApprove =
      !holdByFilter &&
      (hasVoiceAudio ? state.wallet.autoApproveVoiceNotes : state.wallet.autoApproveDonations);

    const rule = state.alertRules.donation;
    const soundPreset = hasVoiceAudio
      ? 'custom-voice'
      : meme
        ? meme.soundPreset
        : rule.soundPreset;

    const item: ModerationItem = {
      id: generateId('mod'),
      type: 'donation',
      platform: 'crypto',
      senderName,
      message: message || (hasVoiceAudio ? '(Mensagem de voz gravada pelo viewer)' : ''),
      stablecoin,
      amountToken,
      amountUsd: validation.amountUsd,
      network,
      txHash: body.txHash?.trim() || generateTxHash(),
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

    if (meme) meme.usageCount += 1;
    if (gif) gif.usageCount += 1;

    // Update live stats & latest monthly report
    if (state.platformStats.length > 0) {
      state.platformStats[0].donationsUsdToday = Number(
        (state.platformStats[0].donationsUsdToday + validation.amountUsd).toFixed(2),
      );
    }
    const latestMonth = state.monthlyReports[state.monthlyReports.length - 1];
    if (latestMonth) {
      latestMonth.donationsUsd = Number((latestMonth.donationsUsd + validation.amountUsd).toFixed(2));
      latestMonth.stablecoinBreakdown[stablecoin] = Number(
        ((latestMonth.stablecoinBreakdown[stablecoin] ?? 0) + validation.amountUsd).toFixed(2),
      );
    }

    state.moderationQueue.unshift(item);
    persistState();

    broadcast({ type: 'moderation:queued', payload: item });
    broadcast({ type: 'stats:updated', payload: state.platformStats });

    if (canAutoApprove && rule.enabled) {
      broadcast({ type: 'alert:trigger', payload: item });
    }

    res.status(201).json({ item, autoTriggered: canAutoApprove });
  });

  // Trigger test / live platform Follow, Sub, or Donation alert
  app.post('/api/events/trigger', (req, res) => {
    const body = req.body as {
      type?: AlertEventType;
      platform?: Platform;
      senderName?: string;
      message?: string;
      amountToken?: number;
      stablecoin?: Stablecoin;
    };

    const eventType: AlertEventType = body.type ?? 'follow';
    const platform: Platform = body.platform ?? 'twitch';
    const senderName = (body.senderName ?? '').trim() || 'ViewerTesteBR';
    const rule = state.alertRules[eventType];

    const isDonation = eventType === 'donation';
    const stablecoin: Stablecoin = body.stablecoin ?? 'USDC';
    const amountToken = isDonation ? Number(body.amountToken ?? 10) : undefined;
    const amountUsd =
      isDonation && amountToken ? convertStablecoinToUsd(stablecoin, amountToken) : undefined;

    const meme = isDonation ? state.memes.find((m) => m.enabled) : undefined;
    const gif = isDonation ? state.gifs.find((g) => g.enabled) : undefined;

    const item: ModerationItem = {
      id: generateId('evt'),
      type: eventType,
      platform: isDonation ? 'crypto' : platform,
      senderName,
      message:
        (body.message ?? '').trim() ||
        (eventType === 'follow'
          ? `Novo seguidor na ${platform.toUpperCase()}!`
          : eventType === 'sub'
            ? `Assinatura confirmada na ${platform.toUpperCase()}!`
            : 'Teste de alerta CryptoLive para StreamLabs!'),
      stablecoin: isDonation ? stablecoin : undefined,
      amountToken,
      amountUsd,
      network: isDonation ? 'Base' : undefined,
      txHash: isDonation ? generateTxHash() : undefined,
      memeId: meme?.id,
      memeTitle: meme?.title,
      memeImageUrl: meme?.imageUrl,
      gifId: gif?.id,
      gifTitle: gif?.title,
      gifStickerKey: gif?.stickerKey,
      soundPreset: rule.soundPreset,
      animationPreset: rule.animationPreset,
      status: 'played',
      createdAt: new Date().toISOString(),
      moderatedAt: new Date().toISOString(),
    };

    const targetStat = state.platformStats.find((s) => s.platform === platform);
    if (targetStat) {
      if (eventType === 'follow') targetStat.followersToday += 1;
      if (eventType === 'sub') targetStat.subsToday += 1;
      if (eventType === 'donation' && amountUsd) {
        targetStat.donationsUsdToday = Number((targetStat.donationsUsdToday + amountUsd).toFixed(2));
      }
    }

    state.moderationQueue.unshift(item);
    persistState();

    broadcast({ type: 'moderation:queued', payload: item });
    broadcast({ type: 'stats:updated', payload: state.platformStats });
    if (rule.enabled) {
      broadcast({ type: 'alert:trigger', payload: item });
    }

    res.status(201).json({ item });
  });

  // Moderate item (approve & trigger on StreamLabs overlay, reject, or replay)
  app.post('/api/moderation/:id/action', (req, res) => {
    const { id } = req.params;
    const { action } = req.body as { action?: 'approve' | 'reject' | 'replay' };
    const item = state.moderationQueue.find((m) => m.id === id);

    if (!item) {
      res.status(404).json({ error: 'Item de moderação não encontrado.' });
      return;
    }

    if (action === 'reject') {
      item.status = 'rejected';
      item.moderatedAt = new Date().toISOString();
      persistState();
      broadcast({ type: 'moderation:updated', payload: item });
      res.json({ item });
      return;
    }

    if (action === 'approve' || action === 'replay') {
      item.status = 'played';
      item.moderatedAt = new Date().toISOString();
      persistState();
      broadcast({ type: 'moderation:updated', payload: item });
      broadcast({ type: 'alert:trigger', payload: item });
      res.json({ item });
      return;
    }

    res.status(400).json({ error: 'Ação inválida.' });
  });

  // Unified chat send + spam filter + bot command execution
  app.post('/api/chat/send', (req, res) => {
    const body = req.body as {
      platform?: Platform;
      username?: string;
      role?: ChatRole;
      message?: string;
    };

    const platform: Platform = body.platform ?? 'twitch';
    const displayName = (body.username ?? '').trim() || state.wallet.streamerName;
    const username = displayName.toLowerCase().replace(/\s+/g, '_');
    const role: ChatRole = body.role ?? 'streamer';
    const message = (body.message ?? '').trim();

    if (!message) {
      res.status(400).json({ error: 'Digite uma mensagem para enviar no chat.' });
      return;
    }

    const evaluation = evaluateChatMessage(message, role, state.spamFilter);
    const chatMsg: ChatMessage = {
      id: generateId('msg'),
      platform,
      username,
      displayName,
      role,
      message,
      timestamp: new Date().toISOString(),
      filtered: !evaluation.allowed,
      filterReason: evaluation.reason,
      deleted: !evaluation.allowed,
    };

    state.chatMessages.push(chatMsg);
    if (state.chatMessages.length > 200) {
      state.chatMessages = state.chatMessages.slice(-200);
    }

    const targetStat = state.platformStats.find((s) => s.platform === platform);
    if (targetStat && evaluation.allowed) {
      targetStat.messagesPerMin += 1;
    }

    broadcast({ type: 'chat:message', payload: chatMsg });
    broadcast({ type: 'stats:updated', payload: state.platformStats });

    let botReply: ChatMessage | undefined;

    if (evaluation.allowed) {
      const origin = `${req.protocol}://${req.get('host')}`;
      const cmdResult = matchAndExecuteCommand(
        message,
        role,
        state.botCommands,
        {
          username: displayName,
          streamerName: state.wallet.streamerName,
          walletAddress: state.wallet.evmAddress,
          tipUrl: `${origin}/tip`,
          twitchHandle: state.channels.twitchHandle,
          kickHandle: state.channels.kickHandle,
          youtubeChannelId: state.channels.youtubeChannelId,
        },
        commandLastUsed,
        Date.now(),
      );

      if (cmdResult.matched && cmdResult.commandId) {
        const cmd = state.botCommands.find((c) => c.id === cmdResult.commandId);
        if (cmd && cmdResult.reply) {
          cmd.usageCount += 1;
          commandLastUsed[cmd.id] = Date.now();
          botReply = {
            id: generateId('bot'),
            platform,
            username: 'criptolivebot',
            displayName: 'CriptoLiveBot',
            role: 'bot',
            message: cmdResult.reply,
            timestamp: new Date().toISOString(),
            filtered: false,
          };
          state.chatMessages.push(botReply);
          broadcast({ type: 'chat:message', payload: botReply });
        }
      }
    }

    persistState();
    res.status(201).json({ message: chatMsg, botReply, filteredReason: evaluation.reason });
  });

  app.post('/api/chat/:id/moderate', (req, res) => {
    const { id } = req.params;
    const { action } = req.body as { action?: 'delete' | 'timeout' };
    const msg = state.chatMessages.find((m) => m.id === id);
    if (!msg) {
      res.status(404).json({ error: 'Mensagem não encontrada.' });
      return;
    }
    if (action === 'delete') {
      msg.deleted = true;
    } else if (action === 'timeout') {
      msg.deleted = true;
      msg.timedOut = true;
    } else {
      res.status(400).json({ error: 'Ação inválida.' });
      return;
    }
    persistState();
    broadcast({ type: 'chat:moderated', payload: { id, action } });
    res.json({ message: msg });
  });

  // Update alert rules
  app.put('/api/config/alerts', (req, res) => {
    const body = req.body as Partial<Record<AlertEventType, AlertRuleConfig>>;
    state.alertRules = {
      ...state.alertRules,
      ...body,
    };
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ alertRules: state.alertRules });
  });

  // Update spam filters
  app.put('/api/config/filters', (req, res) => {
    const body = req.body as Partial<SpamFilterConfig>;
    state.spamFilter = {
      ...state.spamFilter,
      ...body,
    };
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ spamFilter: state.spamFilter });
  });

  // Update wallet config
  app.put('/api/config/wallet', (req, res) => {
    const body = req.body as Partial<WalletConfig>;
    state.wallet = {
      ...state.wallet,
      ...body,
    };
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ wallet: state.wallet });
  });

  // Update platform channels
  app.put('/api/config/channels', (req, res) => {
    const body = req.body as Partial<PlatformChannelConfig>;
    state.channels = {
      ...state.channels,
      ...body,
    };
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ channels: state.channels });
  });

  // Bot Commands CRUD
  app.post('/api/commands', (req, res) => {
    const body = req.body as Partial<BotCommand>;
    const trigger = sanitizeCommandTrigger(body.trigger ?? '');
    const response = (body.response ?? '').trim();
    if (!trigger || trigger.length < 2) {
      res.status(400).json({ error: 'Informe um comando válido iniciando com ! (ex: !loja).' });
      return;
    }
    if (!response) {
      res.status(400).json({ error: 'Informe a resposta automática do bot.' });
      return;
    }
    if (state.botCommands.some((c) => c.trigger.toLowerCase() === trigger)) {
      res.status(400).json({ error: `O comando ${trigger} já existe.` });
      return;
    }

    const cmd: BotCommand = {
      id: generateId('cmd'),
      trigger,
      response,
      cooldownSeconds: Number(body.cooldownSeconds ?? 10),
      enabled: body.enabled ?? true,
      roleRequired: body.roleRequired ?? 'all',
      usageCount: 0,
    };
    state.botCommands.push(cmd);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.status(201).json({ command: cmd });
  });

  app.put('/api/commands/:id', (req, res) => {
    const { id } = req.params;
    const idx = state.botCommands.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Comando não encontrado.' });
      return;
    }
    const patch = req.body as Partial<BotCommand>;
    state.botCommands[idx] = {
      ...state.botCommands[idx],
      ...patch,
      trigger: patch.trigger ? sanitizeCommandTrigger(patch.trigger) : state.botCommands[idx].trigger,
    };
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ command: state.botCommands[idx] });
  });

  app.delete('/api/commands/:id', (req, res) => {
    const { id } = req.params;
    state.botCommands = state.botCommands.filter((c) => c.id !== id);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ ok: true });
  });

  // Catalog: Memes & Funny Audio CRUD
  app.post('/api/catalog/memes', (req, res) => {
    const body = req.body as Partial<MemeItem>;
    const title = (body.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Informe o nome do meme ou áudio.' });
      return;
    }
    const item: MemeItem = {
      id: generateId('meme'),
      title,
      category: body.category ?? 'meme',
      imageUrl: body.imageUrl?.trim() || '/src/assets/images/meme_airhorn_party_1796140415816.jpg',
      soundPreset: body.soundPreset ?? 'airhorn',
      minAmountUsd: Math.max(0.5, Number(body.minAmountUsd ?? 1)),
      enabled: body.enabled ?? true,
      usageCount: 0,
    };
    state.memes.push(item);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.status(201).json({ meme: item });
  });

  app.patch('/api/catalog/memes/:id', (req, res) => {
    const { id } = req.params;
    const item = state.memes.find((m) => m.id === id);
    if (!item) {
      res.status(404).json({ error: 'Meme não encontrado.' });
      return;
    }
    Object.assign(item, req.body);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ meme: item });
  });

  app.delete('/api/catalog/memes/:id', (req, res) => {
    const { id } = req.params;
    state.memes = state.memes.filter((m) => m.id !== id);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ ok: true });
  });

  // Catalog: Animated GIFs CRUD
  app.post('/api/catalog/gifs', (req, res) => {
    const body = req.body as Partial<AnimatedGifItem>;
    const title = (body.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Informe o título do GIF animado.' });
      return;
    }
    const customUrl = body.customUrl?.trim();
    if (
      customUrl &&
      !customUrl.startsWith('https://') &&
      !customUrl.startsWith('data:image/') &&
      !customUrl.startsWith('/src/')
    ) {
      res.status(400).json({ error: 'URL de GIF inválida. Use https:// ou envie um arquivo.' });
      return;
    }

    const item: AnimatedGifItem = {
      id: generateId('gif'),
      title,
      stickerKey: body.stickerKey ?? 'dancing-frog',
      customUrl: customUrl || undefined,
      minAmountUsd: Math.max(0.5, Number(body.minAmountUsd ?? 1)),
      enabled: body.enabled ?? true,
      usageCount: 0,
    };
    state.gifs.push(item);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.status(201).json({ gif: item });
  });

  app.patch('/api/catalog/gifs/:id', (req, res) => {
    const { id } = req.params;
    const item = state.gifs.find((g) => g.id === id);
    if (!item) {
      res.status(404).json({ error: 'GIF não encontrado.' });
      return;
    }
    Object.assign(item, req.body);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ gif: item });
  });

  app.delete('/api/catalog/gifs/:id', (req, res) => {
    const { id } = req.params;
    state.gifs = state.gifs.filter((g) => g.id !== id);
    persistState();
    broadcast({ type: 'state:sync', payload: state });
    res.json({ ok: true });
  });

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
