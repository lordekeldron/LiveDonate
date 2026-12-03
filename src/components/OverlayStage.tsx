import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Volume2, Coins, UserPlus, Sparkles, Mic } from 'lucide-react';
import { formatAlertHeadline, convertUsdToBrl } from '../shared/alertsAndAnalytics.ts';
import type { AlertRuleConfig, AlertEventType, ModerationItem } from '../shared/types.ts';
import { AnimatedSticker } from './AnimatedSticker.tsx';
import { PlatformLabel } from './PlatformBadge.tsx';
import { playAlertAudio } from '../utils/soundEngine.ts';

interface OverlayStageProps {
  alert: ModerationItem | null;
  alertRules: Record<AlertEventType, AlertRuleConfig>;
  standalone?: boolean;
  previewMode?: boolean;
  onDismiss?: () => void;
}

export function OverlayStage({
  alert,
  alertRules,
  standalone = false,
  previewMode = false,
  onDismiss,
}: OverlayStageProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (alert) {
      void playAlertAudio(alert.soundPreset, alert.audioDataUrl, {
        isDonation: alert.type === 'donation',
      });
    }
  }, [alert?.id]);

  const rule = alert ? alertRules[alert.type] : undefined;
  const accentColor = rule?.accentColor ?? '#10B981';

  const platformName =
    alert?.platform === 'twitch'
      ? 'Twitch'
      : alert?.platform === 'kick'
        ? 'Kick'
        : alert?.platform === 'youtube'
          ? 'YouTube'
          : alert?.platform === 'pix'
            ? 'Pix'
            : 'Web3';

  const amountLabel =
    alert?.type === 'donation'
      ? alert.paymentMethod === 'pix' || alert.platform === 'pix'
        ? `R$ ${(alert.amountBrl ?? 0).toFixed(2)}`
        : alert.amountToken !== undefined
          ? `${alert.amountToken} ${alert.stablecoin ?? 'USDC'}`
          : undefined
      : undefined;

  const headline =
    alert && rule
      ? formatAlertHeadline(rule, alert.senderName, amountLabel, platformName)
      : '';

  const motionVariant =
    alert?.animationPreset === 'cyber-slide'
      ? { initial: { opacity: 0, x: -64, scale: 0.96 }, animate: { opacity: 1, x: 0, scale: 1 }, exit: { opacity: 0, x: 64 } }
      : alert?.animationPreset === 'trophy-pop' || alert?.animationPreset === 'confetti-burst'
        ? { initial: { opacity: 0, scale: 0.72, y: 24 }, animate: { opacity: 1, scale: 1, y: 0 }, exit: { opacity: 0, scale: 0.85, y: -16 } }
        : { initial: { opacity: 0, y: 36, scale: 0.94 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: -24, scale: 0.96 } };

  const wrapperClass = standalone
    ? `min-h-screen w-full flex flex-col items-center justify-center p-8 relative overflow-hidden ${
        previewMode ? 'bg-[#080B12]' : 'bg-transparent'
      }`
    : 'relative w-full flex-1 min-h-[280px] rounded-xl border border-slate-800 bg-[#090D16] flex items-center justify-center p-6 overflow-hidden';

  return (
    <div className={wrapperClass} data-testid="overlay-stage">
      {previewMode && standalone && (
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, #1e293b 1px, transparent 1px), linear-gradient(to bottom, #1e293b 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
      )}

      {standalone && previewMode && (
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-xs text-slate-400 z-10">
          <span>Modo Preview StreamLabs · Fundo Transparente em OBS (/overlay)</span>
          <a
            href="/"
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium transition-colors"
          >
            Voltar ao Painel
          </a>
        </div>
      )}

      <AnimatePresence mode="wait">
        {alert ? (
          <motion.div
            key={alert.id}
            initial={motionVariant.initial}
            animate={motionVariant.animate}
            exit={motionVariant.exit}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg rounded-2xl bg-[#111827]/95 border border-slate-700/80 shadow-2xl overflow-hidden"
            style={{
              boxShadow: `0 20px 50px -12px ${accentColor}33`,
            }}
          >
            {/* Particle animation layer for coin-rain or confetti-burst */}
            {(alert.animationPreset === 'coin-rain' || alert.animationPreset === 'confetti-burst') && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
                {[12, 28, 45, 64, 82].map((leftPct, idx) => (
                  <span
                    key={leftPct}
                    className="absolute top-0 w-2.5 h-2.5 rounded-full animate-coin-fall"
                    style={{
                      left: `${leftPct}%`,
                      animationDelay: `${idx * 0.25}s`,
                      backgroundColor: idx % 2 === 0 ? accentColor : '#F59E0B',
                    }}
                  />
                ))}
              </div>
            )}

            <div className="h-1 w-full" style={{ backgroundColor: accentColor }} />

            <div className="p-5 flex items-start gap-4 relative">
              {/* Visual Media Slot: Meme Image or Animated GIF Sticker */}
              <div className="shrink-0 flex flex-col gap-2 items-center">
                {alert.memeImageUrl && !imgError ? (
                  <img
                    src={alert.memeImageUrl}
                    alt={alert.memeTitle ?? 'Meme'}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-20 h-20 rounded-xl object-cover border border-slate-700/80 bg-slate-900"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center">
                    {alert.type === 'donation' ? (
                      <Coins className="w-8 h-8 text-emerald-400" />
                    ) : alert.type === 'follow' ? (
                      <UserPlus className="w-8 h-8 text-sky-400" />
                    ) : (
                      <Sparkles className="w-8 h-8 text-amber-400" />
                    )}
                  </div>
                )}

                {alert.gifStickerKey && (
                  <AnimatedSticker
                    stickerKey={alert.gifStickerKey}
                    customUrl={alert.gifCustomUrl}
                    title={alert.gifTitle}
                    size="sm"
                  />
                )}
              </div>

              {/* Alert Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <PlatformLabel platform={alert.platform} />
                    {alert.paymentMethod === 'pix' || alert.platform === 'pix' ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Pix Instantâneo</span>
                        {alert.amountUsd !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-emerald-400 font-semibold">
                              ~US$ {alert.amountUsd.toFixed(2)}
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        {alert.network && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{alert.network}</span>
                          </>
                        )}
                        {alert.amountUsd !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-emerald-400 font-semibold">
                              ~R$ {convertUsdToBrl(alert.amountUsd).toFixed(2)}
                            </span>
                          </>
                        )}
                      </>
                    )}
                  </div>
                  {onDismiss && !standalone && (
                    <button
                      type="button"
                      onClick={onDismiss}
                      className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
                    >
                      Ocultar
                    </button>
                  )}
                </div>

                <h3 className="mt-1.5 text-xl font-bold text-white leading-tight break-words">
                  {headline}
                </h3>

                {alert.message && (
                  <p className="mt-2 text-sm text-slate-200 leading-relaxed break-words">
                    “{alert.message}”
                  </p>
                )}

                <div className="mt-3 flex items-center gap-3 text-xs text-slate-400">
                  {alert.audioDataUrl ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                      <Mic className="w-3.5 h-3.5" />
                      Áudio de voz do viewer ({alert.audioDurationSec ?? 5}s)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5" />
                      {alert.type === 'donation'
                        ? alert.soundPreset === 'ca-ching'
                          ? 'Som: Ca-ching (Donate SFX)'
                          : `Som: Ca-ching + ${alert.soundPreset}`
                        : `Som: ${alert.soundPreset}`}
                    </span>
                  )}
                  {alert.memeTitle && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{alert.memeTitle}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          <div className="text-center max-w-sm">
            <p className="text-sm font-medium text-slate-300">
              {standalone
                ? 'Overlay conectado ao StreamLabs. Aguardando alertas confirmados...'
                : 'Monitor ao vivo do Overlay StreamLabs'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Aprove uma doação na fila abaixo ou dispare um alerta de teste para visualizar a animação e o áudio em tempo real.
            </p>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
