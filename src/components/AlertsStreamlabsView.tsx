import { useState } from 'react';
import { Copy, Check, ExternalLink, Sparkles, Volume2 } from 'lucide-react';
import type {
  AlertEventType,
  AlertRuleConfig,
  AnimationPreset,
  Platform,
  SoundPreset,
} from '../shared/types.ts';
import { playPresetSound } from '../utils/soundEngine.ts';

interface AlertsStreamlabsViewProps {
  alertRules: Record<AlertEventType, AlertRuleConfig>;
  overlayToken: string;
  onUpdateAlertRules: (rules: Record<AlertEventType, AlertRuleConfig>) => Promise<void>;
  onTriggerTestEvent: (type: AlertEventType, platform: Platform) => Promise<void>;
}

const ANIMATIONS: { value: AnimationPreset; label: string }[] = [
  { value: 'coin-rain', label: 'Chuva de Moedas Cripto' },
  { value: 'confetti-burst', label: 'Explosão de Confetes' },
  { value: 'emerald-pulse', label: 'Pulso Esmeralda' },
  { value: 'cyber-slide', label: 'Deslize Broadcast' },
  { value: 'trophy-pop', label: 'Troféu Pop 3D' },
];

const SOUNDS: { value: SoundPreset; label: string }[] = [
  { value: 'ca-ching', label: 'Ca-ching (Donate SFX)' },
  { value: 'coin-chime', label: 'Moeda Arcade' },
  { value: 'cash-register', label: 'Caixa Registradora' },
  { value: 'airhorn', label: 'Buzina de Festa' },
  { value: 'fanfare', label: 'Fanfarra Vitória' },
  { value: 'bruh-bass', label: 'Grave Impacto' },
];

export function AlertsStreamlabsView({
  alertRules,
  overlayToken,
  onUpdateAlertRules,
  onTriggerTestEvent,
}: AlertsStreamlabsViewProps) {
  const [selectedType, setSelectedType] = useState<AlertEventType>('donation');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const overlayUrl = `${origin}/overlay?token=${overlayToken}`;
  const currentRule = alertRules[selectedType];

  function copyOverlayUrl() {
    navigator.clipboard?.writeText(overlayUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  }

  async function updateRule(patch: Partial<AlertRuleConfig>) {
    setSaving(true);
    try {
      const next = {
        ...alertRules,
        [selectedType]: {
          ...currentRule,
          ...patch,
        },
      };
      await onUpdateAlertRules(next);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* StreamLabs OBS Browser Source Card */}
      <section className="rounded-xl border border-slate-800 bg-[#121824] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Integração Direta com StreamLabs Desktop / OBS
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Cole a URL abaixo em uma fonte do tipo <strong className="text-slate-200">Browser Source</strong> no StreamLabs para exibir doações em stablecoins, follows e subs com fundo 100% transparente.
            </p>
          </div>
          <a
            href={`/overlay?preview=1&token=${encodeURIComponent(overlayToken)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 self-start"
          >
            Visualizar Overlay
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            readOnly
            value={overlayUrl}
            aria-label="URL do Browser Source para StreamLabs"
            className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-emerald-300 focus:outline-none"
          />
          <button
            type="button"
            onClick={copyOverlayUrl}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedUrl ? 'URL Copiada!' : 'Copiar URL StreamLabs'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 pt-5 border-t border-slate-800 text-sm">
          <div>
            <p className="font-semibold text-white">01. Adicionar Fonte</p>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              No StreamLabs Desktop, clique em <strong className="text-slate-200">+ Sources</strong> e escolha <strong className="text-slate-200">Browser Source</strong>.
            </p>
          </div>
          <div>
            <p className="font-semibold text-white">02. Resolução Broadcast</p>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Cole a URL copiada acima, defina Largura <span className="font-mono text-slate-200">1920</span> e Altura <span className="font-mono text-slate-200">1080</span> com FPS <span className="font-mono text-slate-200">60</span>.
            </p>
          </div>
          <div>
            <p className="font-semibold text-white">03. Áudio na Cena</p>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Ative <strong className="text-slate-200">Control audio via Streamlabs</strong> para controlar o volume dos memes e áudios de voz dos viewers.
            </p>
          </div>
        </div>
      </section>

      {/* Per-Event Alert Customization */}
      <section className="rounded-xl border border-slate-800 bg-[#121824] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              Configuração de Alertas e Animações Personalizadas
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Personalize separadamente alertas de Doação Confirmada, Novo Seguidor e Nova Inscrição.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-slate-800 self-start">
            {(
              [
                { id: 'donation', label: 'Doação Stablecoin' },
                { id: 'follow', label: 'Novo Follow' },
                { id: 'sub', label: 'Novo Sub' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedType(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedType === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <label className="flex items-center justify-between p-3.5 rounded-lg bg-[#0E1420] border border-slate-800 cursor-pointer">
              <span className="text-sm font-medium text-slate-200">
                Habilitar alerta de {currentRule.label}
              </span>
              <input
                type="checkbox"
                checked={currentRule.enabled}
                disabled={saving}
                onChange={(e) => updateRule({ enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <div>
              <label htmlFor="alert-animation-select" className="block text-xs font-medium text-slate-400 mb-1.5">
                Animação de entrada na tela
              </label>
              <select
                id="alert-animation-select"
                value={currentRule.animationPreset}
                disabled={saving}
                onChange={(e) => updateRule({ animationPreset: e.target.value as AnimationPreset })}
                className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                {ANIMATIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="alert-sound-select" className="block text-xs font-medium text-slate-400 mb-1.5">
                Efeito sonoro padrão
              </label>
              <div className="flex gap-2">
                <select
                  id="alert-sound-select"
                  value={currentRule.soundPreset}
                  disabled={saving}
                  onChange={(e) => updateRule({ soundPreset: e.target.value as SoundPreset })}
                  className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  {SOUNDS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => playPresetSound(currentRule.soundPreset)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                  Ouvir
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="alert-template-input" className="block text-xs font-medium text-slate-400 mb-1.5">
                Texto do alerta (use {'{user}'}, {'{amount}'}, {'{platform}'})
              </label>
              <input
                id="alert-template-input"
                type="text"
                value={currentRule.templateText}
                onChange={(e) => updateRule({ templateText: e.target.value })}
                className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="alert-duration-input" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Duração na tela (segundos)
                </label>
                <input
                  id="alert-duration-input"
                  type="number"
                  min={2}
                  max={15}
                  value={Math.round(currentRule.durationMs / 1000)}
                  onChange={(e) =>
                    updateRule({ durationMs: Math.max(2, Number(e.target.value)) * 1000 })
                  }
                  className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="alert-color-input" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Cor de destaque
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="alert-color-input"
                    type="color"
                    value={currentRule.accentColor}
                    onChange={(e) => updateRule({ accentColor: e.target.value })}
                    className="h-10 w-12 rounded bg-[#0B0F17] border border-slate-700 cursor-pointer"
                  />
                  <span className="font-mono text-xs text-slate-300">
                    {currentRule.accentColor.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <span className="text-xs text-emerald-400">
                {savedNotice ? 'Alterações sincronizadas com o StreamLabs' : ''}
              </span>
              <button
                type="button"
                onClick={() => onTriggerTestEvent(selectedType, 'twitch')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                Disparar Teste Agora
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
