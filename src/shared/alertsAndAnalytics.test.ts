import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMonthlyGrowthSummary,
  computePlatformTotals,
  convertBrlToUsd,
  convertStablecoinToUsd,
  formatAlertHeadline,
  formatMonthlyReportsCsv,
  generatePixPayload,
  validateDonationPayload,
} from './alertsAndAnalytics.ts';
import type { AlertRuleConfig, MonthlyReportRow, PlatformStats, WalletConfig } from './types.ts';

const wallet: WalletConfig = {
  streamerName: 'MaitoManTV',
  streamerAvatarUrl: '/src/assets/images/streamer_avatar_1796140414811.jpg',
  evmAddress: '',
  solanaAddress: '',
  acceptedCoins: ['USDC', 'USDT', 'DAI', 'BRLA'],
  acceptedNetworks: ['Base', 'Polygon', 'Arbitrum', 'Solana'],
  pixEnabled: true,
  pixKey: 'maitomantv@pix.local',
  pixKeyType: 'email',
  pixMerchantCity: 'SAO PAULO',
  minDonationUsd: 1,
  autoApproveDonations: false,
  autoApproveVoiceNotes: false,
  allowViewerVoiceNotes: true,
  maxVoiceSeconds: 15,
  streamlabsOverlayToken: 'cl_live_8921a',
};

test('convertStablecoinToUsd and convertBrlToUsd convert accurately', () => {
  assert.equal(convertStablecoinToUsd('USDC', 15), 15);
  assert.equal(convertStablecoinToUsd('BRLA', 100), 17.5);
  assert.equal(convertStablecoinToUsd('USDT', -5), 0);
  assert.equal(convertBrlToUsd(57.2), 10);
});

test('validateDonationPayload validates crypto and pix donations', () => {
  const validCrypto = validateDonationPayload(
    {
      paymentMethod: 'crypto',
      senderName: 'Gabriel_XP',
      message: 'Bora bater a meta hoje!',
      stablecoin: 'USDC',
      amountToken: 5,
      network: 'Base',
    },
    wallet,
  );
  assert.equal(validCrypto.valid, true);
  assert.equal(validCrypto.amountUsd, 5);

  const validPix = validateDonationPayload(
    {
      paymentMethod: 'pix',
      senderName: 'AnaPix',
      message: 'Mandando um Pix para fortalecer!',
      amountBrl: 20,
    },
    wallet,
  );
  assert.equal(validPix.valid, true);
  assert.equal(validPix.paymentMethod, 'pix');
  assert.equal(validPix.amountBrl, 20);
  assert.ok(validPix.amountUsd >= 3);

  const belowMinPix = validateDonationPayload(
    {
      paymentMethod: 'pix',
      senderName: 'AnaPix',
      message: 'Teste',
      amountBrl: 1,
    },
    wallet,
  );
  assert.equal(belowMinPix.valid, false);
  assert.ok(belowMinPix.errors[0].includes('Pix'));

  const voiceOnly = validateDonationPayload(
    {
      paymentMethod: 'crypto',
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

test('generatePixPayload produces valid EMVCo BR Code with CRC16', () => {
  const payload = generatePixPayload({
    pixKey: 'maitomantv@pix.local',
    merchantName: 'MaitoManTV',
    merchantCity: 'Sao Paulo',
    amountBrl: 15.5,
    txid: 'MAITO123',
  });
  assert.ok(payload.startsWith('000201'));
  assert.ok(payload.includes('br.gov.bcb.pix'));
  assert.ok(payload.includes('540515.50'));
  assert.ok(payload.includes('6304'));
  assert.equal(generatePixPayload({ pixKey: '', merchantName: 'MaitoManTV' }), '');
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
  assert.ok(lines[0].includes('Receita Total (USD)'));
  assert.ok(lines[2].includes('Nov/2026,11500,5000,7500,410,1800.00'));
});
