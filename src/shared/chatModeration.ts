import type { BotCommand, ChatRole, SpamFilterConfig } from './types.ts';

export interface FilterEvaluation {
  allowed: boolean;
  reason?: string;
}

export interface CommandContext {
  username: string;
  streamerName: string;
  walletAddress: string;
  tipUrl: string;
  twitchHandle: string;
  kickHandle: string;
  youtubeChannelId: string;
}

export interface CommandExecutionResult {
  matched: boolean;
  commandId?: string;
  reply?: string;
  reason?: string;
}

const URL_REGEX = /(?:https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(?:com|net|org|io|gg|tv|br|xyz|me|link|club)\b/gi;
const REPEATED_CHAR_REGEX = /(.)\1{6,}/i;

const ROLE_WEIGHT: Record<ChatRole, number> = {
  viewer: 0,
  subscriber: 1,
  vip: 2,
  mod: 3,
  streamer: 4,
  bot: 4,
};

export function sanitizeCommandTrigger(raw: string): string {
  const trimmed = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!trimmed) return '';
  return trimmed.startsWith('!') ? trimmed : `!${trimmed}`;
}

export function evaluateChatMessage(
  message: string,
  role: ChatRole,
  config: SpamFilterConfig,
): FilterEvaluation {
  const clean = message.trim();
  if (!clean) {
    return { allowed: false, reason: 'Mensagem vazia' };
  }

  if (!config.enabled || role === 'streamer' || role === 'mod' || role === 'bot') {
    return { allowed: true };
  }

  const lower = clean.toLowerCase();

  for (const rawWord of config.blockedWords) {
    const word = rawWord.trim().toLowerCase();
    if (!word) continue;
    if (lower.includes(word)) {
      return {
        allowed: false,
        reason: `Palavra bloqueada pelo filtro ("${word}")`,
      };
    }
  }

  if (config.blockLinks) {
    const matches = clean.match(URL_REGEX);
    if (matches && matches.length > 0) {
      const normalizedWhitelist = config.allowedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean);
      const hasDisallowedLink = matches.some((match) => {
        const domainCheck = match.toLowerCase();
        return !normalizedWhitelist.some((allowed) => domainCheck.includes(allowed));
      });
      if (hasDisallowedLink) {
        return {
          allowed: false,
          reason: 'Links externos bloqueados automaticamente',
        };
      }
    }
  }

  if (config.blockRepeatedChars && REPEATED_CHAR_REGEX.test(clean)) {
    return {
      allowed: false,
      reason: 'Excesso de caracteres repetidos (spam)',
    };
  }

  if (config.blockCaps) {
    const letters = clean.replace(/[^a-zA-ZÀ-ÿ]/g, '');
    if (letters.length >= 10) {
      const upperCount = letters.replace(/[^A-ZÀ-Ý]/g, '').length;
      const capsPercent = (upperCount / letters.length) * 100;
      if (capsPercent >= config.capsThresholdPercent) {
        return {
          allowed: false,
          reason: `Excesso de letras maiúsculas (${Math.round(capsPercent)}%)`,
        };
      }
    }
  }

  return { allowed: true };
}

export function matchAndExecuteCommand(
  message: string,
  role: ChatRole,
  commands: BotCommand[],
  context: CommandContext,
  lastUsedMap: Record<string, number>,
  nowMs: number,
): CommandExecutionResult {
  const trimmed = message.trim();
  if (!trimmed.startsWith('!')) {
    return { matched: false };
  }

  const firstToken = trimmed.split(/\s+/)[0].toLowerCase();
  const cmd = commands.find((c) => c.enabled && sanitizeCommandTrigger(c.trigger) === firstToken);

  if (!cmd) {
    return { matched: false };
  }

  const minRoleWeight =
    cmd.roleRequired === 'mod' ? 3 : cmd.roleRequired === 'subscriber' ? 1 : 0;
  if (ROLE_WEIGHT[role] < minRoleWeight) {
    return {
      matched: true,
      commandId: cmd.id,
      reason: `Comando ${cmd.trigger} restrito a ${cmd.roleRequired}`,
    };
  }

  const lastUsed = lastUsedMap[cmd.id] ?? 0;
  if (role !== 'streamer' && role !== 'mod' && nowMs - lastUsed < cmd.cooldownSeconds * 1000) {
    return {
      matched: true,
      commandId: cmd.id,
      reason: `Cooldown ativo para ${cmd.trigger}`,
    };
  }

  const rendered = cmd.response
    .replaceAll('{user}', context.username)
    .replaceAll('{streamer}', context.streamerName)
    .replaceAll('{wallet}', context.walletAddress)
    .replaceAll('{tipUrl}', context.tipUrl)
    .replaceAll('{twitch}', context.twitchHandle)
    .replaceAll('{kick}', context.kickHandle)
    .replaceAll('{youtube}', context.youtubeChannelId);

  return {
    matched: true,
    commandId: cmd.id,
    reply: rendered,
  };
}
