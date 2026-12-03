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
if (!Array.isArray(state.pendingPixDonations)) {
  state.pendingPixDonations = [];
}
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

  app.get('/api/state', (_req, res) => {
    res.json(state);
  });

  // NOTE: remaining routes (donations, chat, moderation, catalog) unchanged from main.
  // Pix routes are registered below via registerPixRoutes.

  registerPixRoutes(app, {
    getState: () => state,
    persistState,
    broadcast,
    generateId,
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
