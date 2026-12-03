import { useState } from 'react';
import { Copy, Check, ExternalLink, ShieldCheck } from 'lucide-react';
import { convertUsdToBrl } from '../shared/alertsAndAnalytics.ts';
import type {
  CryptoNetwork,
  ModerationItem,
  Stablecoin,
  WalletConfig,
} from '../shared/types.ts';

interface WalletViewProps {
  wallet: WalletConfig;
  donations: ModerationItem[];
  onUpdateWallet: (wallet: WalletConfig) => Promise<void>;
  onOpenTipPage: () => void;
}

const ALL_COINS: Stablecoin[] = ['USDC', 'USDT', 'DAI', 'BRLA'];
const ALL_NETWORKS: CryptoNetwork[] = ['Base', 'Polygon', 'Arbitrum', 'Solana'];

export function WalletView({
  wallet,
  donations,
  onUpdateWallet,
  onOpenTipPage,
}: WalletViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const publicTipUrl = `${origin}/tip`;

  const cryptoDonations = donations.filter((d) => d.type === 'donation');

  function copyValue(key: string, val: string) {
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function savePatch(patch: Partial<WalletConfig>) {
    setSaving(true);
    try {
      await onUpdateWallet({ ...wallet, ...patch });
    } finally {
      setSaving(false);
    }
  }

  function toggleCoin(coin: Stablecoin) {
    const exists = wallet.acceptedCoins.includes(coin);
    if (exists && wallet.acceptedCoins.length === 1) return;
    const next = exists
      ? wallet.acceptedCoins.filter((c) => c !== coin)
      : [...wallet.acceptedCoins, coin];
    savePatch({ acceptedCoins: next });
  }

  function toggleNetwork(network: CryptoNetwork) {
    const exists = wallet.acceptedNetworks.includes(network);
    if (exists && wallet.acceptedNetworks.length === 1) return;
    const next = exists
      ? wallet.acceptedNetworks.filter((n) => n !== network)
      : [...wallet.acceptedNetworks, network];
    savePatch({ acceptedNetworks: next });
  }

  return (
    <div className="space-y-6">
      {/* Public Tip Link & Wallet Addresses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#121824] p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Carteiras de Recebimento em Stablecoins
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Os pagamentos vão direto para sua carteira sem custódia de terceiros.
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

          <div className="space-y-3">
            <div>
              <label htmlFor="evm-wallet-input" className="block text-xs font-medium text-slate-400 mb-1">
                Endereço EVM (Base · Polygon · Arbitrum)
              </label>
              <div className="flex gap-2">
                <input
                  id="evm-wallet-input"
                  type="text"
                  value={wallet.evmAddress}
                  onChange={(e) => savePatch({ evmAddress: e.target.value })}
                  className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => copyValue('evm', wallet.evmAddress)}
                  className="px-3 py-2 rounded-lg bg-[#1A2234] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                  aria-label="Copiar endereço EVM"
                >
                  {copiedKey === 'evm' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sol-wallet-input" className="block text-xs font-medium text-slate-400 mb-1">
                Endereço Solana (SPL USDC / USDT)
              </label>
              <div className="flex gap-2">
                <input
                  id="sol-wallet-input"
                  type="text"
                  value={wallet.solanaAddress}
                  onChange={(e) => savePatch({ solanaAddress: e.target.value })}
                  className="flex-1 rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => copyValue('sol', wallet.solanaAddress)}
                  className="px-3 py-2 rounded-lg bg-[#1A2234] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                  aria-label="Copiar endereço Solana"
                >
                  {copiedKey === 'sol' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="public-tip-url" className="block text-xs font-medium text-slate-400 mb-1">
                Link público para divulgar no chat (!pix / !carteira)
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
                onChange={(e) => savePatch({ minDonationUsd: Math.max(0.5, Number(e.target.value)) })}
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
            Histórico de Pagamentos em Stablecoins
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0E1420] text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-5 font-medium">Apoiador</th>
                <th className="py-3 px-4 font-medium">Rede</th>
                <th className="py-3 px-4 font-medium">Tx Hash</th>
                <th className="py-3 px-4 font-medium text-right">Valor Token</th>
                <th className="py-3 px-4 font-medium text-right">Equiv. BRL</th>
                <th className="py-3 px-5 font-medium text-right">Moderação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {cryptoDonations.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#161E2E]/60 transition-colors">
                  <td className="py-3 px-5 font-medium text-white">{tx.senderName}</td>
                  <td className="py-3 px-4 text-slate-300">{tx.network ?? 'Base'}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-400">
                    {tx.txHash ? `${tx.txHash.slice(0, 12)}...${tx.txHash.slice(-6)}` : '-'}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-emerald-400 font-semibold">
                    {tx.amountToken} {tx.stablecoin}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-slate-300">
                    R$ {convertUsdToBrl(tx.amountUsd ?? 0).toFixed(2)}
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
