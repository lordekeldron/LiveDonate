import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateChatMessage,
  matchAndExecuteCommand,
  sanitizeCommandTrigger,
} from './chatModeration.ts';
import type { BotCommand, SpamFilterConfig } from './types.ts';

const baseFilter: SpamFilterConfig = {
  enabled: true,
  blockLinks: true,
  allowedDomains: ['criptolive.app', 'twitch.tv'],
  blockCaps: true,
  capsThresholdPercent: 70,
  blockRepeatedChars: true,
  blockedWords: ['scam', 'golpe', 'phishing'],
  slowModeSeconds: 3,
  autoHoldDonationsWithBlockedWords: true,
};

const sampleCommands: BotCommand[] = [
  {
    id: 'cmd-1',
    trigger: '!carteira',
    response: '{user}, envie stablecoins em {tipUrl} (Carteira: {wallet})',
    cooldownSeconds: 10,
    enabled: true,
    roleRequired: 'all',
    usageCount: 0,
  },
  {
    id: 'cmd-2',
    trigger: '!modonly',
    response: 'Apenas moderadores.',
    cooldownSeconds: 5,
    enabled: true,
    roleRequired: 'mod',
    usageCount: 0,
  },
];

test('sanitizeCommandTrigger normalizes prefix and case', () => {
  assert.equal(sanitizeCommandTrigger(' PIX '), '!pix');
  assert.equal(sanitizeCommandTrigger('!Carteira'), '!carteira');
  assert.equal(sanitizeCommandTrigger('   '), '');
});

test('evaluateChatMessage blocks profanity, disallowed links, caps, and repeated chars', () => {
  const clean = evaluateChatMessage('Salve chat, bora jogar!', 'viewer', baseFilter);
  assert.equal(clean.allowed, true);

  const profanity = evaluateChatMessage('Esse link é golpe puro', 'viewer', baseFilter);
  assert.equal(profanity.allowed, false);

  const badLink = evaluateChatMessage('Entre em https://free-coins-evil.xyz agora', 'viewer', baseFilter);
  assert.equal(badLink.allowed, false);

  const allowedLink = evaluateChatMessage('Olha meu clipe em https://twitch.tv/clip/123', 'viewer', baseFilter);
  assert.equal(allowedLink.allowed, true);

  const caps = evaluateChatMessage('OLHA ISSO AQUI CHAT GOOOOOOOL', 'viewer', baseFilter);
  assert.equal(caps.allowed, false);

  const spamChars = evaluateChatMessage('kkkkkkkKKKKKKKK', 'viewer', baseFilter);
  assert.equal(spamChars.allowed, false);

  const modBypass = evaluateChatMessage('https://link-do-streamer.io', 'mod', baseFilter);
  assert.equal(modBypass.allowed, true);
});

test('matchAndExecuteCommand resolves variables, enforces cooldowns and roles', () => {
  const ctx = {
    username: 'LucasBR',
    streamerName: 'BrunoLive',
    walletAddress: '0x71C...9A2B',
    tipUrl: 'https://criptolive.app/tip',
    twitchHandle: 'brunolive',
    kickHandle: 'brunolive_kick',
    youtubeChannelId: '@BrunoLive',
  };

  const lastUsed: Record<string, number> = {};
  const firstRun = matchAndExecuteCommand('!carteira', 'viewer', sampleCommands, ctx, lastUsed, 10000);
  assert.equal(firstRun.matched, true);
  assert.equal(
    firstRun.reply,
    'LucasBR, envie stablecoins em https://criptolive.app/tip (Carteira: 0x71C...9A2B)',
  );

  lastUsed['cmd-1'] = 10000;
  const cooldownRun = matchAndExecuteCommand('!carteira', 'viewer', sampleCommands, ctx, lastUsed, 12000);
  assert.equal(cooldownRun.matched, true);
  assert.equal(cooldownRun.reply, undefined);
  assert.ok(cooldownRun.reason?.includes('Cooldown'));

  const modBlocked = matchAndExecuteCommand('!modonly', 'viewer', sampleCommands, ctx, lastUsed, 20000);
  assert.equal(modBlocked.matched, true);
  assert.equal(modBlocked.reply, undefined);

  const modAllowed = matchAndExecuteCommand('!modonly', 'mod', sampleCommands, ctx, lastUsed, 20000);
  assert.equal(modAllowed.reply, 'Apenas moderadores.');
});
