import { useState } from 'react';
import { Download } from 'lucide-react';
import {
  computeMonthlyGrowthSummary,
  computePlatformTotals,
  convertUsdToBrl,
  formatMonthlyReportsCsv,
} from '../shared/alertsAndAnalytics.ts';
import type { MonthlyReportRow, PlatformStats } from '../shared/types.ts';
import { PlatformLabel } from './PlatformBadge.tsx';

interface AnalyticsViewProps {
  platformStats: PlatformStats[];
  monthlyReports: MonthlyReportRow[];
}

export function AnalyticsView({ platformStats, monthlyReports }: AnalyticsViewProps) {
  const [chartMetric, setChartMetric] = useState<'audience' | 'revenue'>('audience');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    monthlyReports[monthlyReports.length - 1]?.month ?? '',
  );

  const totals = computePlatformTotals(platformStats);
  const growth = computeMonthlyGrowthSummary(monthlyReports);

  const activeReport =
    monthlyReports.find((r) => r.month === selectedMonth) ??
    monthlyReports[monthlyReports.length - 1];

  const maxAudience = Math.max(
    1,
    ...monthlyReports.map((r) => r.twitchFollowers + r.kickFollowers + r.youtubeSubscribers),
  );
  const maxRevenue = Math.max(1, ...monthlyReports.map((r) => r.donationsUsd));

  function handleExportCsv() {
    const csv = formatMonthlyReportsCsv(monthlyReports);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `criptolive-relatorio-mensal-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Real-time Aggregated Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#121824] p-5">
          <p className="text-xs font-medium text-slate-400">Espectadores Ao Vivo</p>
          <p className="mt-2 text-2xl font-bold font-mono text-white">
            {totals.totalLiveViewers.toLocaleString('pt-BR')}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Twitch + Kick + YouTube
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#121824] p-5">
          <p className="text-xs font-medium text-slate-400">Receita Hoje (Stablecoins)</p>
          <p className="mt-2 text-2xl font-bold font-mono text-emerald-400">
            ${totals.totalDonationsUsdToday.toFixed(2)}
          </p>
          <p className="mt-1 text-xs font-mono text-slate-400">
            ~R$ {convertUsdToBrl(totals.totalDonationsUsdToday).toFixed(2)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#121824] p-5">
          <p className="text-xs font-medium text-slate-400">Follows & Subs Hoje</p>
          <p className="mt-2 text-2xl font-bold font-mono text-white">
            +{totals.totalFollowersToday} / +{totals.totalSubsToday}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Alertas disparados hoje
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#121824] p-5">
          <p className="text-xs font-medium text-slate-400">Velocidade do Chat</p>
          <p className="mt-2 text-2xl font-bold font-mono text-white">
            {totals.avgMessagesPerMin} msg/min
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Crescimento público: +{growth.followerGrowthPercent}%
          </p>
        </div>
      </section>

      {/* Per-Platform Real-Time Performance */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-white">
          Desempenho em Tempo Real por Plataforma
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {platformStats.map((stat) => (
            <div
              key={stat.platform}
              className="rounded-xl border border-slate-800 bg-[#121824] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <PlatformLabel platform={stat.platform} />
                <span className="font-mono text-xs text-emerald-400 font-semibold">
                  +{stat.growthPercent.toFixed(1)}% mês
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-400">Ao vivo agora</p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-white">
                    {stat.viewersLive.toLocaleString('pt-BR')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Pico hoje</p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-slate-200">
                    {stat.peakViewers.toLocaleString('pt-BR')}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Chat / min</p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-200">
                    {stat.messagesPerMin}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Receita hoje</p>
                  <p className="mt-0.5 font-mono font-semibold text-emerald-400">
                    ${stat.donationsUsdToday.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Follows hoje: <strong className="font-mono text-slate-200">+{stat.followersToday}</strong></span>
                <span>Subs hoje: <strong className="font-mono text-slate-200">+{stat.subsToday}</strong></span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Monthly Audience Growth Chart & Breakdown */}
      <section className="rounded-xl border border-slate-800 bg-[#121824] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Relatórios Mensais de Crescimento de Público
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Total acumulado de seguidores: <span className="font-mono text-slate-200">{growth.totalFollowersEnd.toLocaleString('pt-BR')}</span> · Melhor mês de receita: <span className="text-emerald-400 font-medium">{growth.bestMonthLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setChartMetric('audience')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartMetric === 'audience'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Público Total
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartMetric === 'revenue'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Receita Stablecoin
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* Interactive Bar Chart */}
        <div className="grid grid-cols-6 gap-3 items-end h-52 pt-6 pb-2 border-b border-slate-800">
          {monthlyReports.map((row) => {
            const totalFollowers =
              row.twitchFollowers + row.kickFollowers + row.youtubeSubscribers;
            const pct =
              chartMetric === 'audience'
                ? Math.round((totalFollowers / maxAudience) * 100)
                : Math.round((row.donationsUsd / maxRevenue) * 100);
            const isSelected = activeReport?.month === row.month;

            return (
              <button
                key={row.month}
                type="button"
                onClick={() => setSelectedMonth(row.month)}
                className="group flex flex-col items-center gap-2 h-full justify-end focus:outline-none"
              >
                <span className="font-mono text-[11px] text-slate-300 group-hover:text-white">
                  {chartMetric === 'audience'
                    ? `${(totalFollowers / 1000).toFixed(1)}k`
                    : `$${Math.round(row.donationsUsd)}`}
                </span>

                <div className="w-full max-w-[56px] h-32 bg-[#0B0F17] rounded-t-lg flex items-end overflow-hidden border border-slate-800/80">
                  {chartMetric === 'audience' ? (
                    <div
                      className={`w-full flex flex-col justify-end transition-all duration-300 ${
                        isSelected ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                      }`}
                      style={{ height: `${Math.max(12, pct)}%` }}
                    >
                      <div
                        className="w-full bg-[#FF0033]/80"
                        style={{ height: `${(row.youtubeSubscribers / totalFollowers) * 100}%` }}
                      />
                      <div
                        className="w-full bg-[#53FC18]/80"
                        style={{ height: `${(row.kickFollowers / totalFollowers) * 100}%` }}
                      />
                      <div
                        className="w-full bg-[#9146FF]"
                        style={{ height: `${(row.twitchFollowers / totalFollowers) * 100}%` }}
                      />
                    </div>
                  ) : (
                    <div
                      className={`w-full rounded-t-sm transition-all duration-300 ${
                        isSelected ? 'bg-emerald-400' : 'bg-emerald-600/80 group-hover:bg-emerald-500'
                      }`}
                      style={{ height: `${Math.max(12, pct)}%` }}
                    />
                  )}
                </div>

                <span
                  className={`text-xs font-medium ${
                    isSelected ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {row.monthLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Legend & Active Month Breakdown */}
        {activeReport && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
            <div>
              <p className="text-slate-400">Mês Selecionado</p>
              <p className="mt-1 text-sm font-semibold text-white">{activeReport.monthLabel}</p>
            </div>
            <div>
              <p className="text-slate-400">Twitch Seguidores</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#A970FF]">
                {activeReport.twitchFollowers.toLocaleString('pt-BR')}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Kick Seguidores</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#53FC18]">
                {activeReport.kickFollowers.toLocaleString('pt-BR')}
              </p>
            </div>
            <div>
              <p className="text-slate-400">YouTube Inscritos</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#FF4E6A]">
                {activeReport.youtubeSubscribers.toLocaleString('pt-BR')}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Retenção / Média Ao Vivo</p>
              <p className="mt-1 font-mono text-sm font-semibold text-emerald-400">
                {activeReport.retentionRate.toFixed(1)}% · {activeReport.avgConcurrentViewers}
              </p>
            </div>
          </div>
        )}

        {/* Detailed Monthly Table */}
        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0E1420] text-xs text-slate-400 border-y border-slate-800">
              <tr>
                <th className="py-3 px-4 font-medium">Mês</th>
                <th className="py-3 px-4 font-medium text-right">Twitch</th>
                <th className="py-3 px-4 font-medium text-right">Kick</th>
                <th className="py-3 px-4 font-medium text-right">YouTube</th>
                <th className="py-3 px-4 font-medium text-right">Novos Subs</th>
                <th className="py-3 px-4 font-medium text-right">USDC / USDT</th>
                <th className="py-3 px-4 font-medium text-right">Total USD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {monthlyReports.map((r) => (
                <tr
                  key={r.month}
                  onClick={() => setSelectedMonth(r.month)}
                  className={`cursor-pointer transition-colors ${
                    activeReport?.month === r.month ? 'bg-[#161E2E]' : 'hover:bg-[#161E2E]/50'
                  }`}
                >
                  <td className="py-3 px-4 font-medium text-white">{r.monthLabel}</td>
                  <td className="py-3 px-4 font-mono text-right text-slate-300">
                    {r.twitchFollowers.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-slate-300">
                    {r.kickFollowers.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-slate-300">
                    {r.youtubeSubscribers.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-slate-200">
                    {r.totalSubs}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-slate-400">
                    ${r.stablecoinBreakdown.USDC} / ${r.stablecoinBreakdown.USDT}
                  </td>
                  <td className="py-3 px-4 font-mono text-right text-emerald-400 font-semibold">
                    ${r.donationsUsd.toFixed(2)}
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
