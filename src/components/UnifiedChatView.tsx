import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Trash2,
  Clock,
  ShieldAlert,
  Plus,
  Terminal,
  Check,
  Bot,
} from 'lucide-react';
import type {
  BotCommand,
  ChatMessage,
  ChatRole,
  Platform,
  PlatformChannelConfig,
  SpamFilterConfig,
} from '../shared/types.ts';
import { PlatformLabel } from './PlatformBadge.tsx';

interface UnifiedChatViewProps {
  messages: ChatMessage[];
  spamFilter: SpamFilterConfig;
  commands: BotCommand[];
  channels: PlatformChannelConfig;
  onSendChat: (payload: {
    platform: Platform;
    username: string;
    role: ChatRole;
    message: string;
  }) => Promise<{ filteredReason?: string }>;
  onModerateChat: (id: string, action: 'delete' | 'timeout') => Promise<void>;
  onUpdateSpamFilter: (config: SpamFilterConfig) => Promise<void>;
  onUpdateChannels: (channels: PlatformChannelConfig) => Promise<void>;
  onCreateCommand: (cmd: Omit<BotCommand, 'id' | 'usageCount'>) => Promise<string | null>;
  onToggleCommand: (cmd: BotCommand) => Promise<void>;
  onDeleteCommand: (id: string) => Promise<void>;
}

export function UnifiedChatView({
  messages,
  spamFilter,
  commands,
  channels,
  onSendChat,
  onModerateChat,
  onUpdateSpamFilter,
  onUpdateChannels,
  onCreateCommand,
  onToggleCommand,
  onDeleteCommand,
}: UnifiedChatViewProps) {
  const [platformFilter, setPlatformFilter] = useState<'all' | Platform>('all');
  const [sendPlatform, setSendPlatform] = useState<Platform>('twitch');
  const [senderMode, setSenderMode] = useState<'streamer' | 'viewer'>('streamer');
  const [viewerHandle, setViewerHandle] = useState('Gabriel_Chat');
  const [chatInput, setChatInput] = useState('');
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Filter config local draft
  const [newBlockedWord, setNewBlockedWord] = useState('');
  const [savingFilter, setSavingFilter] = useState(false);
  const [savedFilterMsg, setSavedFilterMsg] = useState(false);

  // Command creator state
  const [cmdTrigger, setCmdTrigger] = useState('');
  const [cmdResponse, setCmdResponse] = useState('');
  const [cmdCooldown, setCmdCooldown] = useState(10);
  const [cmdRole, setCmdRole] = useState<'all' | 'subscriber' | 'mod'>('all');
  const [cmdError, setCmdError] = useState<string | null>(null);

  const visibleMessages = messages.filter((m) =>
    platformFilter === 'all' ? true : m.platform === platformFilter,
  );
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [visibleMessages.length, platformFilter]);

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setSending(true);
    setChatNotice(null);
    try {
      const res = await onSendChat({
        platform: sendPlatform,
        username: senderMode === 'streamer' ? channels.twitchHandle || 'Streamer' : viewerHandle,
        role: senderMode,
        message: chatInput,
      });
      if (res.filteredReason) {
        setChatNotice(`Bot bloqueou automaticamente: ${res.filteredReason}`);
      }
      setChatInput('');
    } finally {
      setSending(false);
    }
  }

  async function handleSaveFilter(next: SpamFilterConfig) {
    setSavingFilter(true);
    try {
      await onUpdateSpamFilter(next);
      setSavedFilterMsg(true);
      setTimeout(() => setSavedFilterMsg(false), 1800);
    } finally {
      setSavingFilter(false);
    }
  }

  async function handleAddBlockedWord(e: React.FormEvent) {
    e.preventDefault();
    const w = newBlockedWord.trim().toLowerCase();
    if (!w) return;
    if (!spamFilter.blockedWords.includes(w)) {
      await handleSaveFilter({
        ...spamFilter,
        blockedWords: [...spamFilter.blockedWords, w],
      });
    }
    setNewBlockedWord('');
  }

  async function handleAddCommand(e: React.FormEvent) {
    e.preventDefault();
    setCmdError(null);
    const err = await onCreateCommand({
      trigger: cmdTrigger,
      response: cmdResponse,
      cooldownSeconds: cmdCooldown,
      enabled: true,
      roleRequired: cmdRole,
    });
    if (err) {
      setCmdError(err);
    } else {
      setCmdTrigger('');
      setCmdResponse('');
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Unified Chat Feed */}
      <section className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#121824] flex flex-col">
        <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Chat Unificado (Twitch · Kick · YouTube)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Canais ativos: {channels.twitchHandle} · {channels.kickHandle} · {channels.youtubeChannelId}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-slate-800 self-start">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'twitch', label: 'Twitch' },
                { id: 'kick', label: 'Kick' },
                { id: 'youtube', label: 'YouTube' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPlatformFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  platformFilter === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Channel Connections Bar */}
        <div className="px-5 py-3 bg-[#0E1420] border-b border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {(
            [
              {
                key: 'twitch',
                label: 'Twitch',
                value: channels.twitchHandle,
                connected: channels.twitchConnected,
              },
              {
                key: 'kick',
                label: 'Kick',
                value: channels.kickHandle,
                connected: channels.kickConnected,
              },
              {
                key: 'youtube',
                label: 'YouTube',
                value: channels.youtubeChannelId,
                connected: channels.youtubeConnected,
              },
            ] as const
          ).map((ch) => (
            <div key={ch.key} className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-slate-400">{ch.label}: </span>
                <span className="font-medium text-slate-200 truncate">{ch.value}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateChannels({
                    ...channels,
                    [`${ch.key}Connected`]: !ch.connected,
                  } as PlatformChannelConfig)
                }
                className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  ch.connected
                    ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {ch.connected ? 'Conectado' : 'Conectar'}
              </button>
            </div>
          ))}
        </div>

        {/* Messages Stream */}
        <div
          ref={feedRef}
          className="p-5 space-y-3 h-[420px] overflow-y-auto"
          data-testid="unified-chat-feed"
        >
          {visibleMessages.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-12">
              Nenhuma mensagem nesta plataforma ainda.
            </p>
          ) : (
            visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start justify-between gap-3 rounded-lg px-3 py-2.5 ${
                  msg.role === 'bot'
                    ? 'bg-emerald-950/30 border border-emerald-800/40'
                    : msg.filtered || msg.deleted
                      ? 'bg-rose-950/25 border border-rose-900/40 opacity-75'
                      : 'bg-[#0E1420] border border-slate-800/80'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <PlatformLabel platform={msg.platform} />
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span
                      className={`font-semibold ${
                        msg.role === 'bot'
                          ? 'text-emerald-400'
                          : msg.role === 'streamer'
                            ? 'text-amber-300'
                            : 'text-white'
                      }`}
                    >
                      {msg.displayName}
                    </span>
                    {msg.role === 'bot' && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                        <Bot className="w-3 h-3" /> Bot
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-slate-500">
                      {new Date(msg.timestamp).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  {msg.deleted ? (
                    <p className="mt-1 text-xs italic text-rose-300">
                      {msg.timedOut
                        ? `Usuário silenciado (timeout) — ${msg.filterReason ?? 'Moderação manual'}`
                        : `Mensagem removida — ${msg.filterReason ?? 'Moderação manual'}`}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-slate-200 break-words">{msg.message}</p>
                  )}
                </div>

                {!msg.deleted && msg.role !== 'bot' && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onModerateChat(msg.id, 'delete')}
                      aria-label={`Apagar mensagem de ${msg.displayName}`}
                      title="Apagar mensagem"
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-950/50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onModerateChat(msg.id, 'timeout')}
                      aria-label={`Dar timeout em ${msg.displayName}`}
                      title="Timeout 10 min"
                      className="p-1.5 rounded-md text-slate-400 hover:text-amber-300 hover:bg-amber-950/50 transition-colors"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Composer */}
        <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800 space-y-3">
          {chatNotice && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/50 border border-rose-800/60 text-xs text-rose-200">
              {chatNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="chat-send-platform" className="sr-only">
              Plataforma de envio
            </label>
            <select
              id="chat-send-platform"
              value={sendPlatform}
              onChange={(e) => setSendPlatform(e.target.value as Platform)}
              className="rounded-lg bg-[#0B0F17] border border-slate-700 px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="twitch">Enviar na Twitch</option>
              <option value="kick">Enviar na Kick</option>
              <option value="youtube">Enviar no YouTube</option>
            </select>

            <label htmlFor="chat-sender-role" className="sr-only">
              Modo de envio
            </label>
            <select
              id="chat-sender-role"
              value={senderMode}
              onChange={(e) => setSenderMode(e.target.value as 'streamer' | 'viewer')}
              className="rounded-lg bg-[#0B0F17] border border-slate-700 px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="streamer">Como Streamer</option>
              <option value="viewer">Simular Viewer (testar filtros/bot)</option>
            </select>

            {senderMode === 'viewer' && (
              <input
                type="text"
                value={viewerHandle}
                onChange={(e) => setViewerHandle(e.target.value)}
                aria-label="Nome do viewer simulado"
                placeholder="Nome do viewer"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-2.5 py-1.5 text-slate-200 w-36 focus:outline-none focus:border-emerald-500"
              />
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              aria-label="Mensagem no chat unificado"
              placeholder="Digite uma mensagem ou comando (ex: !pix, !carteira, !memes)..."
              className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Enviar
            </button>
          </div>
        </form>
      </section>

      {/* Right: Bot Moderation Filters & Custom Commands */}
      <div className="xl:col-span-5 space-y-6">
        {/* Spam & Content Filters */}
        <section className="rounded-xl border border-slate-800 bg-[#121824] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-white">
                Bot & Filtros Anti-Spam
              </h2>
            </div>
            {savedFilterMsg && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <Check className="w-3.5 h-3.5" /> Salvo
              </span>
            )}
          </div>

          <div className="space-y-2.5 text-sm">
            {[
              {
                key: 'enabled' as const,
                label: 'Moderação automática do Bot ativa',
                value: spamFilter.enabled,
              },
              {
                key: 'blockLinks' as const,
                label: 'Bloquear links externos não autorizados',
                value: spamFilter.blockLinks,
              },
              {
                key: 'blockCaps' as const,
                label: `Bloquear excesso de CAIXA ALTA (>= ${spamFilter.capsThresholdPercent}%)`,
                value: spamFilter.blockCaps,
              },
              {
                key: 'blockRepeatedChars' as const,
                label: 'Bloquear flood de caracteres repetidos',
                value: spamFilter.blockRepeatedChars,
              },
              {
                key: 'autoHoldDonationsWithBlockedWords' as const,
                label: 'Reter doações com palavras bloqueadas na fila',
                value: spamFilter.autoHoldDonationsWithBlockedWords,
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
              >
                <span className="text-slate-300">{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.value}
                  disabled={savingFilter}
                  onChange={(e) =>
                    handleSaveFilter({
                      ...spamFilter,
                      [item.key]: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
              </label>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <p className="text-xs font-medium text-slate-400">
              Palavras proibidas ({spamFilter.blockedWords.length})
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              {spamFilter.blockedWords.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() =>
                    handleSaveFilter({
                      ...spamFilter,
                      blockedWords: spamFilter.blockedWords.filter((w) => w !== word),
                    })
                  }
                  className="px-2.5 py-1 rounded-md bg-[#0B0F17] border border-slate-700 text-slate-300 hover:border-rose-600 hover:text-rose-300 transition-colors"
                  title="Clique para remover palavra"
                >
                  {word} ×
                </button>
              ))}
            </div>

            <form onSubmit={handleAddBlockedWord} className="flex gap-2">
              <input
                type="text"
                value={newBlockedWord}
                onChange={(e) => setNewBlockedWord(e.target.value)}
                aria-label="Adicionar palavra proibida"
                placeholder="Nova palavra proibida..."
                className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                Adicionar
              </button>
            </form>
          </div>
        </section>

        {/* Custom Bot Commands */}
        <section className="rounded-xl border border-slate-800 bg-[#121824] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">
              Comandos Personalizados do Chat
            </h2>
          </div>

          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {commands.map((cmd) => (
              <div
                key={cmd.id}
                className="p-3 rounded-lg bg-[#0E1420] border border-slate-800 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-emerald-400">
                      {cmd.trigger}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{cmd.cooldownSeconds}s cooldown</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-slate-400">{cmd.usageCount} usos</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300 break-words">{cmd.response}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleCommand(cmd)}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                      cmd.enabled
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {cmd.enabled ? 'Ativo' : 'Pausado'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCommand(cmd.id)}
                    aria-label={`Remover comando ${cmd.trigger}`}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddCommand} className="pt-3 border-t border-slate-800 space-y-2.5">
            <p className="text-xs font-medium text-slate-400">
              Criar novo comando (variáveis: {'{user}'}, {'{wallet}'}, {'{tipUrl}'})
            </p>
            {cmdError && (
              <p className="text-xs text-rose-400">{cmdError}</p>
            )}
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={cmdTrigger}
                onChange={(e) => setCmdTrigger(e.target.value)}
                aria-label="Gatilho do comando"
                placeholder="!loja"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
              />
              <select
                value={cmdRole}
                onChange={(e) => setCmdRole(e.target.value as 'all' | 'subscriber' | 'mod')}
                aria-label="Permissão do comando"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">Todos</option>
                <option value="subscriber">Subs</option>
                <option value="mod">Mods</option>
              </select>
              <input
                type="number"
                min={0}
                value={cmdCooldown}
                onChange={(e) => setCmdCooldown(Number(e.target.value))}
                aria-label="Cooldown em segundos"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={cmdResponse}
                onChange={(e) => setCmdResponse(e.target.value)}
                aria-label="Resposta automática do comando"
                placeholder="Resposta do bot no chat..."
                className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Criar
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
