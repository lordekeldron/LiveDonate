import { useState } from 'react';
import {
  Check,
  X,
  Play,
  RotateCcw,
  Coins,
  UserPlus,
  Star,
  Mic,
  Volume2,
  ExternalLink,
} from 'lucide-react';
import { convertUsdToBrl } from '../shared/alertsAndAnalytics.ts';
import type {
  AlertEventType,
  AlertRuleConfig,
  ModerationItem,
  ModerationStatus,
  Platform,
} from '../shared/types.ts';
import { AnimatedSticker } from './AnimatedSticker.tsx';
import { OverlayStage } from './OverlayStage.tsx';
import { PlatformLabel } from './PlatformBadge.tsx';
import { playAlertAudio } from '../utils/soundEngine.ts';

interface ModerationViewProps {
  queue: ModerationItem[];
  alertRules: Record<AlertEventType, AlertRuleConfig>;
  overlayToken: string;
  activeOverlayAlert: ModerationItem | null;
  onDismissOverlay: () => void;
  onModerateAction: (id: string, action: 'approve' | 'reject' | 'replay') => Promise<void>;
  onTriggerTestEvent: (type: AlertEventType, platform: Platform) => Promise<void>;
}

export function ModerationView({
  queue,
  alertRules,
  overlayToken,
  activeOverlayAlert,
  onDismissOverlay,
  onModerateAction,
  onTriggerTestEvent,
}: ModerationViewProps) {
  const [filter, setFilter] = useState<'all' | ModerationStatus>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testingType, setTestingType] = useState<AlertEventType | null>(null);
  const [testPlatform, setTestPlatform] = useState<Platform>('twitch');

  const pendingCount = queue.filter((i) => i.status === 'pending').length;
  const filteredQueue = queue.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'approved') return item.status === 'approved' || item.status === 'played';
    return item.status === filter;
  });

  async function handleAction(id: string, action: 'approve' | 'reject' | 'replay') {
    setBusyId(id);
    try {
      await onModerateAction(id, action);
    } finally {
      setBusyId(null);
    }
  }

  async function handleTest(type: AlertEventType) {
    setTestingType(type);
    try {
      await onTriggerTestEvent(type, testPlatform);
    } finally {
      setTestingType(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Overlay Monitor + Quick Broadcast Triggers */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-white">
              Monitor do Overlay (StreamLabs / OBS)
            </h2>
            <a
              href={`/overlay?preview=1&token=${encodeURIComponent(overlayToken)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              Abrir Tela Cheia
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <OverlayStage
            alert={activeOverlayAlert}
            alertRules={alertRules}
            onDismiss={onDismissOverlay}
          />
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#121824] p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              Disparo Rápido de Alertas
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Teste os alertas de Doação, Follow e Sub em tempo real no seu Browser Source do StreamLabs.
            </p>

            <div className="mt-4">
              <label htmlFor="test-platform-select" className="block text-xs font-medium text-slate-400 mb-1.5">
                Plataforma de origem para Follow / Sub
              </label>
              <select
                id="test-platform-select"
                value={testPlatform}
                onChange={(e) => setTestPlatform(e.target.value as Platform)}
                className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                <option value="twitch">Twitch</option>
                <option value="kick">Kick</option>
                <option value="youtube">YouTube</option>
              </select>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
            <button
              type="button"
              disabled={testingType !== null}
              onClick={() => handleTest('donation')}
              className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2">
                <Coins className="w-4 h-4" />
                Testar Doação USDC
              </span>
              <span className="font-mono text-xs text-emerald-100">$10.00</span>
            </button>

            <button
              type="button"
              disabled={testingType !== null}
              onClick={() => handleTest('follow')}
              className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 disabled:opacity-60 text-slate-100 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-400" />
                Testar Novo Follow
              </span>
              <span className="text-xs text-slate-400 capitalize">{testPlatform}</span>
            </button>

            <button
              type="button"
              disabled={testingType !== null}
              onClick={() => handleTest('sub')}
              className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 disabled:opacity-60 text-slate-100 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-400" />
                Testar Novo Sub
              </span>
              <span className="text-xs text-slate-400 capitalize">{testPlatform}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Real-time Moderation Queue */}
      <section className="rounded-xl border border-slate-800 bg-[#121824]">
        <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Fila de Moderação em Tempo Real ({pendingCount} pendentes)
            </h2>
            <p className="mt-0.5 text-sm text-slate-400">
              Ouça áudios enviados pelos viewers, revise memes e GIFs e aprove antes de exibir na livestream.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-slate-800 self-start">
            {(
              [
                { id: 'pending', label: `Pendentes (${pendingCount})` },
                { id: 'approved', label: 'Exibidos' },
                { id: 'rejected', label: 'Rejeitados' },
                { id: 'all', label: 'Todos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-800/80">
          {filteredQueue.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-300">
                Nenhum item nesta visualização de moderação.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Novas doações em stablecoins, áudios de voz e alertas aparecerão aqui instantaneamente via WebSocket.
              </p>
            </div>
          ) : (
            filteredQueue.map((item) => {
              const isPending = item.status === 'pending';
              const isRejected = item.status === 'rejected';
              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#161E2E]/60 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    {item.memeImageUrl ? (
                      <img
                        src={item.memeImageUrl}
                        alt={item.memeTitle ?? 'Meme'}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-lg object-cover border border-slate-700 shrink-0"
                      />
                    ) : item.gifStickerKey ? (
                      <AnimatedSticker
                        stickerKey={item.gifStickerKey}
                        customUrl={item.gifCustomUrl}
                        title={item.gifTitle}
                        size="sm"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-[#1A2234] border border-slate-700 flex items-center justify-center shrink-0">
                        <Coins className="w-5 h-5 text-emerald-400" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="text-sm font-semibold text-white">
                          {item.senderName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <PlatformLabel platform={item.platform} />
                        {item.paymentMethod === 'pix' || item.platform === 'pix' ? (
                          item.amountBrl !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-emerald-400">
                                R$ {item.amountBrl.toFixed(2)}
                                {item.amountUsd !== undefined ? ` (~US$ ${item.amountUsd.toFixed(2)})` : ''}
                              </span>
                            </>
                          )
                        ) : (
                          item.amountToken !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-emerald-400">
                                {item.amountToken} {item.stablecoin} (~R$ {convertUsdToBrl(item.amountUsd ?? 0).toFixed(2)})
                              </span>
                            </>
                          )
                        )}
                        {item.network && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.network}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isPending
                              ? 'text-amber-400 font-medium'
                              : isRejected
                                ? 'text-rose-400 font-medium'
                                : 'text-emerald-400 font-medium'
                          }
                        >
                          {isPending ? 'Aguardando aprovação' : isRejected ? 'Rejeitado' : 'Exibido na live'}
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm text-slate-200 break-words">
                        {item.message}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                        {item.memeTitle && <span>Meme: {item.memeTitle}</span>}
                        {item.gifTitle && <span>GIF: {item.gifTitle}</span>}
                        {item.pixEndToEndId && (
                          <span className="font-mono">
                            Pix: {item.pixEndToEndId.slice(0, 10)}...{item.pixEndToEndId.slice(-6)}
                          </span>
                        )}
                        {item.txHash && (
                          <span className="font-mono">
                            Tx: {item.txHash.slice(0, 10)}...{item.txHash.slice(-6)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void playAlertAudio(item.soundPreset, item.audioDataUrl, {
                              isDonation: item.type === 'donation',
                            })
                          }
                          className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                        >
                          {item.audioDataUrl ? <Mic className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                          {item.audioDataUrl
                            ? `Ouvir áudio do viewer (${item.audioDurationSec ?? 5}s)`
                            : `Pré-escutar som (${item.soundPreset})`}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleAction(item.id, 'approve')}
                          aria-label={`Aprovar e tocar alerta de ${item.senderName}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Aprovar e Tocar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleAction(item.id, 'reject')}
                          aria-label={`Rejeitar doação de ${item.senderName}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A2234] hover:bg-rose-950/70 border border-slate-700 hover:border-rose-700/60 disabled:opacity-60 text-slate-200 hover:text-rose-200 text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          Rejeitar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleAction(item.id, 'replay')}
                        aria-label={`Reexibir alerta de ${item.senderName}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 disabled:opacity-60 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        {item.status === 'rejected' ? (
                          <>
                            <Play className="w-3.5 h-3.5 text-emerald-400" />
                            Reconsiderar e Tocar
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                            Reexibir na Live
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
