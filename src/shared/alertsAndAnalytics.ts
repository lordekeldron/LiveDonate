import type {
  AlertEventType,
  AlertRuleConfig,
  MonthlyReportRow,
  PaymentMethod,
  PlatformStats,
  Stablecoin,
  WalletConfig,
} from './types.ts';

export const STABLECOIN_USD_RATE: Record<Stablecoin, number> = {
  USDC: 1.0,
  USDT: 1.0,
  DAI: 1.0,
  BRLA: 0.175,
};

export const USD_TO_BRL_RATE = 5.72;

export function convertStablecoinToUsd(coin: Stablecoin, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Number((amount * STABLECOIN_USD_RATE[coin]).toFixed(2));
}

export function convertUsdToBrl(usd: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  return Number((usd * USD_TO_BRL_RATE).toFixed(2));
}

export function convertBrlToUsd(brl: number): number {
  if (!Number.isFinite(brl) || brl <= 0) return 0;
  return Number((brl / USD_TO_BRL_RATE).toFixed(2));
}

export interface DonationValidationInput {
  paymentMethod?: PaymentMethod;
  senderName: string;
  message: string;
  stablecoin?: Stablecoin;
  amountToken?: number;
  amountBrl?: number;
  network?: string;
  hasVoiceAudio?: boolean;
}

export interface DonationValidationResult {
  valid: boolean;
  paymentMethod: PaymentMethod;
  amountUsd: number;
  amountBrl: number;
  errors: string[];
}

export function validateDonationPayload(
  input: DonationValidationInput,
  wallet: Pick<
    WalletConfig,
    'acceptedCoins' | 'minDonationUsd' | 'pixEnabled'
  >,
): DonationValidationResult {
  const errors: string[] = [];
  const paymentMethod: PaymentMethod = input.paymentMethod === 'pix' ? 'pix' : 'crypto';
  const sender = input.senderName.trim();
  const msg = input.message.trim();

  let amountUsd = 0;
  let amountBrl = 0;

  if (paymentMethod === 'pix') {
    amountBrl = Number((input.amountBrl ?? 0).toFixed(2));
    amountUsd = convertBrlToUsd(amountBrl);

    if (!wallet.pixEnabled) {
      errors.push('Doações via Pix estão desativadas pelo streamer no momento.');
    }
    if (!Number.isFinite(amountBrl) || amountBrl <= 0) {
      errors.push('Informe um valor em Reais (R$) maior que zero.');
    } else if (amountUsd < wallet.minDonationUsd) {
      errors.push(
        `Valor mínimo para alerta Pix é R$ ${convertUsdToBrl(wallet.minDonationUsd).toFixed(2)} (~$${wallet.minDonationUsd.toFixed(2)} USD).`,
      );
    }
  } else {
    const coin = input.stablecoin ?? 'USDC';
    const tokenAmt = Number(input.amountToken ?? 0);
    amountUsd = convertStablecoinToUsd(coin, tokenAmt);
    amountBrl = convertUsdToBrl(amountUsd);

    if (!wallet.acceptedCoins.includes(coin)) {
      errors.push(`A stablecoin ${coin} não está habilitada pelo streamer.`);
    }
    if (!Number.isFinite(tokenAmt) || tokenAmt <= 0) {
      errors.push('Informe um valor válido maior que zero.');
    } else if (amountUsd < wallet.minDonationUsd) {
      errors.push(
        `Valor mínimo para alerta é $${wallet.minDonationUsd.toFixed(2)} USD (~R$ ${convertUsdToBrl(wallet.minDonationUsd).toFixed(2)}).`,
      );
    }
  }

  if (sender.length < 2 || sender.length > 32) {
    errors.push('O nome do apoiador deve ter entre 2 e 32 caracteres.');
  }
  if (!msg && !input.hasVoiceAudio) {
    errors.push('Digite uma mensagem ou grave um áudio de voz para enviar com a doação.');
  }
  if (msg.length > 220) {
    errors.push('A mensagem não pode ultrapassar 220 caracteres.');
  }

  return {
    valid: errors.length === 0,
    paymentMethod,
    amountUsd,
    amountBrl,
    errors,
  };
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function generatePixPayload(params: {
  pixKey: string;
  merchantName: string;
  merchantCity?: string;
  amountBrl?: number;
  txid?: string;
}): string {
  const key = params.pixKey.trim();
  if (!key) return '';

  const cleanName = params.merchantName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .slice(0, 25) || 'MaitoManTV';

  const cleanCity = (params.merchantCity || 'SAO PAULO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, 15) || 'SAO PAULO';

  const cleanTxid = (params.txid || 'CRIPTOLIVE')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 25) || 'CRIPTOLIVE';

  const merchantAccountInfo = tlv('00', 'br.gov.bcb.pix') + tlv('01', key);
  const amountBlock =
    params.amountBrl && params.amountBrl > 0
      ? tlv('54', params.amountBrl.toFixed(2))
      : '';

  const base =
    tlv('00', '01') +
    tlv('26', merchantAccountInfo) +
    tlv('52', '0000') +
    tlv('53', '986') +
    amountBlock +
    tlv('58', 'BR') +
    tlv('59', cleanName) +
    tlv('60', cleanCity) +
    tlv('62', tlv('05', cleanTxid)) +
    '6304';

  return base + crc16Ccitt(base);
}

export function formatAlertHeadline(
  rule: AlertRuleConfig,
  senderName: string,
  amountLabel?: string,
  platformLabel?: string,
): string {
  return rule.templateText
    .replaceAll('{user}', senderName)
    .replaceAll('{amount}', amountLabel ?? '')
    .replaceAll('{platform}', platformLabel ?? '');
}

export function resolveAnimationDuration(
  type: AlertEventType,
  amountUsd: number | undefined,
  rule: AlertRuleConfig,
): number {
  if (type === 'donation' && amountUsd && amountUsd >= 50) {
    return Math.min(12000, rule.durationMs + 2500);
  }
  return rule.durationMs;
}

export interface PlatformTotalsSummary {
  totalLiveViewers: number;
  totalFollowersToday: number;
  totalSubsToday: number;
  totalDonationsUsdToday: number;
  avgMessagesPerMin: number;
}

export function computePlatformTotals(stats: PlatformStats[]): PlatformTotalsSummary {
  if (stats.length === 0) {
    return {
      totalLiveViewers: 0,
      totalFollowersToday: 0,
      totalSubsToday: 0,
      totalDonationsUsdToday: 0,
      avgMessagesPerMin: 0,
    };
  }

  const totalLiveViewers = stats.reduce((acc, s) => acc + s.viewersLive, 0);
  const totalFollowersToday = stats.reduce((acc, s) => acc + s.followersToday, 0);
  const totalSubsToday = stats.reduce((acc, s) => acc + s.subsToday, 0);
  const totalDonationsUsdToday = Number(
    stats.reduce((acc, s) => acc + s.donationsUsdToday, 0).toFixed(2),
  );
  const avgMessagesPerMin = Math.round(
    stats.reduce((acc, s) => acc + s.messagesPerMin, 0),
  );

  return {
    totalLiveViewers,
    totalFollowersToday,
    totalSubsToday,
    totalDonationsUsdToday,
    avgMessagesPerMin,
  };
}

export interface MonthlyGrowthSummary {
  totalDonationsUsd: number;
  totalFollowersEnd: number;
  followerGrowthPercent: number;
  revenueGrowthPercent: number;
  bestMonthLabel: string;
}

export function computeMonthlyGrowthSummary(reports: MonthlyReportRow[]): MonthlyGrowthSummary {
  if (reports.length === 0) {
    return {
      totalDonationsUsd: 0,
      totalFollowersEnd: 0,
      followerGrowthPercent: 0,
      revenueGrowthPercent: 0,
      bestMonthLabel: '-',
    };
  }

  const totalDonationsUsd = Number(
    reports.reduce((sum, r) => sum + r.donationsUsd, 0).toFixed(2),
  );
  const first = reports[0];
  const last = reports[reports.length - 1];
  const startFollowers = first.twitchFollowers + first.kickFollowers + first.youtubeSubscribers;
  const endFollowers = last.twitchFollowers + last.kickFollowers + last.youtubeSubscribers;

  const followerGrowthPercent =
    startFollowers > 0
      ? Number((((endFollowers - startFollowers) / startFollowers) * 100).toFixed(1))
      : 0;

  const prev = reports.length >= 2 ? reports[reports.length - 2] : first;
  const revenueGrowthPercent =
    prev.donationsUsd > 0
      ? Number((((last.donationsUsd - prev.donationsUsd) / prev.donationsUsd) * 100).toFixed(1))
      : 0;

  let best = reports[0];
  for (const row of reports) {
    if (row.donationsUsd > best.donationsUsd) best = row;
  }

  return {
    totalDonationsUsd,
    totalFollowersEnd: endFollowers,
    followerGrowthPercent,
    revenueGrowthPercent,
    bestMonthLabel: best.monthLabel,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function formatMonthlyReportsCsv(reports: MonthlyReportRow[]): string {
  const headers = [
    'Mes',
    'Seguidores Twitch',
    'Seguidores Kick',
    'Inscritos YouTube',
    'Total Novos Subs',
    'Receita Total (USD)',
    'USDC (USD)',
    'USDT (USD)',
    'DAI (USD)',
    'BRLA (USD)',
    'Media Espectadores Simultaneos',
    'Retencao (%)',
  ];

  const rows = reports.map((r) =>
    [
      r.monthLabel,
      r.twitchFollowers,
      r.kickFollowers,
      r.youtubeSubscribers,
      r.totalSubs,
      r.donationsUsd.toFixed(2),
      r.stablecoinBreakdown.USDC.toFixed(2),
      r.stablecoinBreakdown.USDT.toFixed(2),
      r.stablecoinBreakdown.DAI.toFixed(2),
      r.stablecoinBreakdown.BRLA.toFixed(2),
      r.avgConcurrentViewers,
      r.retentionRate.toFixed(1),
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
