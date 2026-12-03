import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMonthlyGrowthSummary,
  computePlatformTotals,
  convertStablecoinToUsd,
  formatAlertHeadline,
  formatMonthlyReportsCsv,
  validateDonationPayload,
} from './alertsAndAnalytics.ts';
import type { AlertRuleConfig, MonthlyReportRow, PlatformStats, WalletConfig } from './types.ts';

const wallet: WalletConfig = {
  streamerName: 'BrunoLive',
  streamerAvatarUrl: '/src/assets/images/streamer_avatar_1796140414811.jpg',
  evmAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
  solanaAddress: '8xKp9Q3mV2tYwL4nZr1J6cBdE9aH5uF2wT7vM3kP9sQx',
  acceptedCoins: ['USDC', 'USDT', 'DAI', 'BRLA'],
  acceptedNetworks: ['Base', 'Polygon', 'Arbitrum', 'Solana'],
  minDonationUsd: 1,
  autoApproveDonations: false,
  autoApproveVoiceNotes: false,
  allowViewerVoiceNotes: true,
  maxVoiceSeconds: 15,
  streamlabsOverlayToken: 'cl_live_8921a',
};

test('convertStablecoinToUsd converts USD pegs and BRLA accurately', () => {
  assert.equal(convertStablecoinToUsd('USDC', 15), 15);
  assert.equal(convertStablecoinToUsd('BRLA', 100), 17.5);
  assert.equal(convertStablecoinToUsd('USDT', -5), 0);
});

test('validateDonationPayload validates minimum amount, sender name, and voice/message', () => {
  const valid = validateDonationPayload(
    {
      senderName: 'Gabriel_XP',
      message: 'Bora bater a meta hoje!',
      stablecoin: 'USDC',
      amountToken: 5,
      network: 'Base',
    },
    wallet,
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.amountUsd, 5);

  const belowMin = validateDonationPayload(
    {
      senderName: 'Gabriel_XP',
      message: 'Teste',
      stablecoin: 'USDC',
      amountToken: 0.5,
      network: 'Polygon',
    },
    wallet,
  );
  assert.equal(belowMin.valid, false);
  assert.ok(belowMin.errors[0].includes('mínimo'));

  const voiceOnly = validateDonationPayload(
    {
      senderName: 'Gabriel_XP',
      message: '',
      stablecoin: 'BRLA',
      amountToken: 10,
      network: 'Polygon',
      hasVoiceAudio: true,
    },
    wallet,
  );
  assert.equal(voiceOnly.valid, true);
});

test('formatAlertHeadline replaces dynamic placeholders', () => {
  const rule: AlertRuleConfig = {
    type: 'sub',
    label: 'Nova Inscrição',
    enabled: true,
    animationPreset: 'confetti-burst',
    soundPreset: 'fanfare',
    accentColor: '#10B981',
    durationMs: 6000,
    minAmountUsd: 0,
    templateText: '{user} assinou o canal na {platform}!',
    showMessage: true,
    ttsEnabled: false,
  };
  assert.equal(
    formatAlertHeadline(rule, 'MarianaCS', undefined, 'Twitch'),
    'MarianaCS assinou o canal na Twitch!',
  );
});

test('computePlatformTotals, computeMonthlyGrowthSummary, and CSV export produce exact calculations', () => {
  const stats: PlatformStats[] = [
    {
      platform: 'twitch',
      viewersLive: 1200,
      peakViewers: 1600,
      messagesPerMin: 84,
      followersToday: 42,
      subsToday: 11,
      donationsUsdToday: 145.5,
      growthPercent: 12.4,
    },
    {
      platform: 'kick',
      viewersLive: 800,
      peakViewers: 950,
      messagesPerMin: 52,
      followersToday: 28,
      subsToday: 6,
      donationsUsdToday: 89.25,
      growthPercent: 18.2,
    },
  ];

  const totals = computePlatformTotals(stats);
  assert.equal(totals.totalLiveViewers, 2000);
  assert.equal(totals.totalDonationsUsdToday, 234.75);
  assert.equal(totals.avgMessagesPerMin, 136);

  const reports: MonthlyReportRow[] = [
    {
      month: '2026-10',
      monthLabel: 'Out/2026',
      twitchFollowers: 10000,
      kickFollowers: 4000,
      youtubeSubscribers: 6000,
      totalSubs: 320,
      donationsUsd: 1200,
      stablecoinBreakdown: { USDC: 700, USDT: 300, DAI: 100, BRLA: 100 },
      avgConcurrentViewers: 1100,
      retentionRate: 62.5,
    },
    {
      month: '2026-11',
      monthLabel: 'Nov/2026',
      twitchFollowers: 11500,
      kickFollowers: 5000,
      youtubeSubscribers: 7500,
      totalSubs: 410,
      donationsUsd: 1800,
      stablecoinBreakdown: { USDC: 1050, USDT: 450, DAI: 120, BRLA: 180 },
      avgConcurrentViewers: 1420,
      retentionRate: 68.4,
    },
  ];

  const summary = computeMonthlyGrowthSummary(reports);
  assert.equal(summary.totalDonationsUsd, 3000);
  assert.equal(summary.totalFollowersEnd, 24000);
  assert.equal(summary.followerGrowthPercent, 20);
  assert.equal(summary.revenueGrowthPercent, 50);
  assert.equal(summary.bestMonthLabel, 'Nov/2026');

  const csv = formatMonthlyReportsCsv(reports);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].includes('Receita Stablecoins (USD)'));
  assert.ok(lines[2].includes('Nov/2026,11500,5000,7500,410,1800.00'));
});
