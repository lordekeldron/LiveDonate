import { useEffect, useState } from 'react';
import { Copy, Check, ExternalLink, ShieldCheck, Camera, QrCode } from 'lucide-react';
import { convertUsdToBrl } from '../shared/alertsAndAnalytics.ts';
import type {
  CryptoNetwork,
  ModerationItem,
  PixKeyType,
  Stablecoin,
  WalletConfig,
} from '../shared/types.ts';
import { PlatformLabel } from './PlatformBadge.tsx';

interface WalletViewProps {
  wallet: WalletConfig;
  donations: ModerationItem[];
  onUpdateWallet: (wallet: WalletConfig) => Promise<void>;
  onOpenTipPage: () => void;
}

const ALL_COINS: Stablecoin[] = ['USDC', 'USDT', 'DAI', 'BRLA'];
const ALL_NETWORKS: CryptoNetwork[] = ['Base', 'Polygon', 'Arbitrum', 'Solana'];
const PIX_TYPES: { value: PixKeyType; label: string }[] = [
  { value: 'aleatoria', label: 'Chave Aleatória (EVP)' },
  { value: 'email', label: 'E-mail' },
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'telefone', label: 'Telefone' },
];

export function WalletView({
  wallet,
  donations,
  onUpdateWallet,
  onOpenTipPage,
}: WalletViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [streamerNameDraft, setStreamerNameDraft] = useState(wallet.streamerName);
  const [avatarUrlDraft, setAvatarUrlDraft] = useState(wallet.streamerAvatarUrl);
  const [evmDraft, setEvmDraft] = useState(wallet.evmAddress);
  const [solanaDraft, setSolanaDraft] = useState(wallet.solanaAddress);
  const [pixKeyDraft, setPixKeyDraft] = useState(wallet.pixKey);
  const [pixCityDraft, setPixCityDraft] = useState(wallet.pixMerchantCity);

  useEffect(() => {
    setStreamerNameDraft(wallet.streamerName);
    setAvatarUrlDraft(wallet.streamerAvatarUrl);
    setEvmDraft(wallet.evmAddress);
    setSolanaDraft(wallet.solanaAddress);
    setPixKeyDraft(wallet.pixKey);
    setPixCityDraft(wallet.pixMerchantCity);
  }, [
    wallet.streamerName,
    wallet.streamerAvatarUrl,
    wallet.evmAddress,
    wallet.solanaAddress,
    wallet.pixKey,
    wallet.pixMerchantCity,
  ]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const publicTipUrl = `${origin}/tip`;
  const allDonations = donations.filter((d) => d.type === 'donation');

  function copyValue(key: string, val: string) {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function savePatch(patch: Partial<WalletConfig>, feedbackText = 'Configurações salvas') {
    setSaving(true);
    setAvatarError(null);
    try {
      await onUpdateWallet({ ...wallet, ...patch });
      setSavedFeedback(feedbackText);
      setTimeout(() => setSavedFeedback(null), 2200);
    } finally {
      setSaving(false);
    }
  }

  function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError(null);
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError('Escolha uma imagem de até 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrlDraft(reader.result);
        void savePatch({ streamerAvatarUrl: reader.result }, 'Foto de perfil atualizada!');
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const trimmedUrl = avatarUrlDraft.trim();
    if (
      trimmedUrl &&
      !trimmedUrl.startsWith('data:image/') &&
      !trimmedUrl.startsWith('https://') &&
      !trimmedUrl.startsWith('/src/')
    ) {
      setAvatarError('A URL da foto deve começar com https:// ou ser enviada do dispositivo.');
      return;
    }
    await savePatch(
      {
        streamerName: streamerNameDraft.trim() || 'MaitoManTV',
        streamerAvatarUrl: trimmedUrl || wallet.streamerAvatarUrl,
      },
      'Perfil atualizado!',
    );
  }

  async function handleSaveReceivingAccounts(e: React.FormEvent) {
    e.preventDefault();
    await savePatch(
      {
        evmAddress: evmDraft.trim(),
        solanaAddress: solanaDraft.trim(),
        pixKey: pixKeyDraft.trim(),
        pixMerchantCity: pixCityDraft.trim() || 'SAO PAULO',
      },
      'Carteiras e Chave Pix salvas!',
    );
  }

  function toggleCoin(coin: Stablecoin) {
    const exists = wallet.acceptedCoins.includes(coin);
    if (exists && wallet.acceptedCoins.length === 1) return;
    const next = exists
      ? wallet.acceptedCoins.filter((c) => c !== coin)
      : [...wallet.acceptedCoins, coin];
    void savePatch({ acceptedCoins: next });
  }

  function toggleNetwork(network: CryptoNetwork) {
    const exists = wallet.acceptedNetworks.includes(network);
    if (exists && wallet.acceptedNetworks.length === 1) return;
    const next = exists
      ? wallet.acceptedNetworks.filter((n) => n !== network)
      : [...wallet.acceptedNetworks, network];
    void savePatch({ acceptedNetworks: next });
  }

  return (
    <div className="space-y-6">
      {/* Streamer Profile & Avatar Management */}
      <section className="rounded-xl border border-slate-800 bg-[#121824] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              Perfil do Streamer (Exibido na Página de Doação)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Personalize seu nickname e foto de perfil visíveis para os viewers em /tip.
            </p>
          </div>
          {savedFeedback && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Check className="w-4 h-4" />
              {savedFeedback}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveProfile} className="mt-5 flex flex-col md:flex-row items-start md:items-end gap-5">
          <div className="flex items-center gap-4 shrink-0">
            <img
              src={avatarUrlDraft || wallet.streamerAvatarUrl}
              alt={streamerNameDraft || wallet.streamerName}
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-full object-cover border border-emerald-500/40 bg-slate-900"
            />
            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 cursor-pointer transition-colors">
                <Camera className="w-3.5 h-3.5 text-emerald-400" />
                Trocar Foto de Perfil
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
              <p className="text-[11px] text-slate-500">PNG, JPG ou WEBP até 2 MB</p>
            </div>
          </div>

          <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="streamer-nickname" className="block text-xs font-medium text-slate-400 mb-1.5">
                Nickname do Streamer
              </label>
              <input
                id="streamer-nickname"
                type="text"
                value={streamerNameDraft}
                onChange={(e) => setStreamerNameDraft(e.target.value)}
                className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="streamer-avatar-url" className="block text-xs font-medium text-slate-400 mb-1.5">
                Ou URL da foto (https://...)
              </label>
              <input
                id="streamer-avatar-url"
                type="text"
                value={avatarUrlDraft.startsWith('data:') ? '' : avatarUrlDraft}
                onChange={(e) => setAvatarUrlDraft(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Salvar Perfil
          </button>
        </form>
        {avatarError && <p className="mt-2 text-xs text-rose-400">{avatarError}</p>}
      </section>

      {/* Receiving Wallets (Crypto) & Pix Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#121824] p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Recebimento via Pix & Carteiras Cripto
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Informe seus endereços reais de carteira e sua chave Pix. Nenhuma carteira de exemplo é preenchida automaticamente.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenTipPage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Abrir Página de Doação
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleSaveReceivingAccounts} className="space-y-4">
            {/* Pix Section */}
            <div className="p-4 rounded-xl bg-[#0E1420] border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <QrCode className="w-4 h-4 text-teal-400" />
                  Configuração Pix (BRL)
                </span>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wallet.pixEnabled}
                    onChange={(e) => savePatch({ pixEnabled: e.target.checked })}
                    className="w-4 h-4 accent-emerald-500"
                  />
                  Aceitar Pix
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="pix-key-type" className="block text-xs text-slate-400 mb-1">
                    Tipo de Chave
                  </label>
                  <select
                    id="pix-key-type"
                    value={wallet.pixKeyType}
                    onChange={(e) => savePatch({ pixKeyType: e.target.value as PixKeyType })}
                    className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    {PIX_TYPES.map((pt) => (
                      <option key={pt.value} value={pt.value}>
                        {pt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="pix-key-input" className="block text-xs text-slate-400 mb-1">
                    Sua Chave Pix
                  </label>
                  <input
                    id="pix-key-input"
                    type="text"
                    value={pixKeyDraft}
                    onChange={(e) => setPixKeyDraft(e.target.value)}
                    placeholder="Cole sua chave Pix real (e-mail, CPF, telefone ou aleatória)"
                    className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pix-city-input" className="block text-xs text-slate-400 mb-1">
                  Cidade do recebedor (para Pix Copia e Cola)
                </label>
                <input
                  id="pix-city-input"
                  type="text"
                  value={pixCityDraft}
                  onChange={(e) => setPixCityDraft(e.target.value)}
                  placeholder="SAO PAULO"
                  className="w-full sm:w-64 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Crypto Wallets */}
            <div>
              <label htmlFor="evm-wallet-input" className="block text-xs font-medium text-slate-400 mb-1">
                Sua Carteira EVM (Base · Polygon · Arbitrum)
              </label>
              <div className="flex gap-2">
                <input
                  id="evm-wallet-input"
                  type="text"
                  value={evmDraft}
                  onChange={(e) => setEvmDraft(e.target.value)}
                  placeholder="Cole seu endereço 0x... (vazio até você configurar)"
                  className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  disabled={!evmDraft}
                  onClick={() => copyValue('evm', evmDraft)}
                  className="px-3 py-2 rounded-lg bg-[#1A2234] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  aria-label="Copiar endereço EVM"
                >
                  {copiedKey === 'evm' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sol-wallet-input" className="block text-xs font-medium text-slate-400 mb-1">
                Sua Carteira Solana (SPL USDC / USDT)
              </label>
              <div className="flex gap-2">
                <input
                  id="sol-wallet-input"
                  type="text"
                  value={solanaDraft}
                  onChange={(e) => setSolanaDraft(e.target.value)}
                  placeholder="Cole seu endereço Solana... (vazio até você configurar)"
                  className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  disabled={!solanaDraft}
                  onClick={() => copyValue('sol', solanaDraft)}
                  className="px-3 py-2 rounded-lg bg-[#1A2234] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  aria-label="Copiar endereço Solana"
                >
                  {copiedKey === 'sol' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold"
              >
                Salvar Carteiras e Chave Pix
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-800">
            <label htmlFor="public-tip-url" className="block text-xs font-medium text-slate-400 mb-1">
              Link público para viewers (!pix / !carteira)
            </label>
            <div className="flex gap-2">
              <input
                id="public-tip-url"
                type="text"
                readOnly
                value={publicTipUrl}
                className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => copyValue('tip', publicTipUrl)}
                className="px-3 py-2 rounded-lg bg-[#1A2234] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                aria-label="Copiar link público de doação"
              >
                {copiedKey === 'tip' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#121824] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">
              Moedas, Redes & Regras de Confirmação
            </h2>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-400 mb-2">Stablecoins aceitas</p>
            <div className="flex flex-wrap gap-2">
              {ALL_COINS.map((coin) => {
                const active = wallet.acceptedCoins.includes(coin);
                return (
                  <button
                    key={coin}
                    type="button"
                    disabled={saving}
                    onClick={() => toggleCoin(coin)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-[#0B0F17] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {coin}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-400 mb-2">Redes blockchain habilitadas</p>
            <div className="flex flex-wrap gap-2">
              {ALL_NETWORKS.map((net) => {
                const active = wallet.acceptedNetworks.includes(net);
                return (
                  <button
                    key={net}
                    type="button"
                    disabled={saving}
                    onClick={() => toggleNetwork(net)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-[#0B0F17] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {net}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 border-t border-slate-800 text-xs">
            <label className="flex items-center justify-between">
              <span className="text-slate-300">Valor mínimo de alerta (USD)</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={wallet.minDonationUsd}
                onChange={(e) =>
                  savePatch({ minDonationUsd: Math.max(0.5, Number(e.target.value)) })
                }
                className="w-24 rounded-md bg-[#0B0F17] border border-slate-700 px-2.5 py-1.5 font-mono text-right text-slate-100"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Auto-aprovar doações de texto limpo</span>
              <input
                type="checkbox"
                checked={wallet.autoApproveDonations}
                onChange={(e) => savePatch({ autoApproveDonations: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Auto-aprovar áudios de voz dos viewers</span>
              <input
                type="checkbox"
                checked={wallet.autoApproveVoiceNotes}
                onChange={(e) => savePatch({ autoApproveVoiceNotes: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Confirmed Transactions Table */}
      <section className="rounded-xl border border-slate-800 bg-[#121824] overflow-hidden">
        <div className="p-5 border-b border-slate-800">
          <h2 className="text-base font-semibold text-white">
            Histórico de Pagamentos (Pix & Stablecoins)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0E1420] text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-5 font-medium">Apoiador</th>
                <th className="py-3 px-4 font-medium">Método</th>
                <th className="py-3 px-4 font-medium">Referência / Tx</th>
                <th className="py-3 px-4 font-medium text-right">Valor</th>
                <th className="py-3 px-4 font-medium text-right">Equiv. BRL</th>
                <th className="py-3 px-5 font-medium text-right">Moderação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {allDonations.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#161E2E]/60 transition-colors">
                  <td className="py-3 px-5 font-medium text-white">{tx.senderName}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <PlatformLabel platform={tx.paymentMethod === 'pix' ? 'pix' : 'crypto'} />
                      {tx.network && <span>· {tx.network}</span>}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-400">
                    {tx.txHash
                      ? `${tx.txHash.slice(0, 12)}...${tx.txHash.slice(-6)}`
                      : tx.pixEndToEndId
                        ? `${tx.pixEndToEndId.slice(0, 12)}...`
                        : 'Pix'}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-emerald-400 font-semibold">
                    {tx.paymentMethod === 'pix'
                      ? `R$ ${(tx.amountBrl ?? 0).toFixed(2)}`
                      : `${tx.amountToken} ${tx.stablecoin}`}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-slate-300">
                    R$ {(tx.amountBrl ?? convertUsdToBrl(tx.amountUsd ?? 0)).toFixed(2)}
                  </td>
                  <td className="py-3 px-5 text-right text-xs">
                    <span
                      className={
                        tx.status === 'pending'
                          ? 'text-amber-400'
                          : tx.status === 'rejected'
                            ? 'text-rose-400'
                            : 'text-emerald-400'
                      }
                    >
                      {tx.status === 'pending'
                        ? 'Pendente'
                        : tx.status === 'rejected'
                          ? 'Rejeitado'
                          : 'Confirmado'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
