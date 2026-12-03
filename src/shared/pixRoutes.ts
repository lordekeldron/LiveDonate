import type { Express, Request, Response } from 'express';
import {
  createPixCharge,
  getPixPaymentStatus,
} from './pixMercadoPago.ts';
import { evaluateChatMessage } from './chatModeration.ts';
import type {
  AppState,
  ModerationItem,
  PendingPixDonation,
  WsServerEvent,
} from './types.ts';

type Deps = {
  getState: () => AppState;
  persistState: () => void;
  broadcast: (event: WsServerEvent) => void;
  generateId: (prefix: string) => string;
};

export function registerPixRoutes(app: Express, deps: Deps): void {
  const { getState, persistState, broadcast, generateId } = deps;

  async function fulfillPixDonation(pending: PendingPixDonation, paidAt?: string) {
    const state = getState();
    if (pending.status === 'approved') return;

    pending.status = 'approved';
    pending.paidAt = paidAt || new Date().toISOString();

    const meme = pending.memeId
      ? state.memes.find((m) => m.id === pending.memeId)
      : undefined;
    const gif = pending.gifId ? state.gifs.find((g) => g.id === pending.gifId) : undefined;

    if (meme) meme.usageCount += 1;
    if (gif) gif.usageCount += 1;

    const hasVoiceAudio = Boolean(pending.audioDataUrl);
    const filterCheck = pending.message
      ? evaluateChatMessage(pending.message, 'viewer', state.spamFilter)
      : { allowed: true };

    const holdByFilter =
      !filterCheck.allowed && state.spamFilter.autoHoldDonationsWithBlockedWords;
    const canAutoApprove =
      !holdByFilter &&
      (hasVoiceAudio ? state.wallet.autoApproveVoiceNotes : state.wallet.autoApproveDonations);

    const rule = state.alertRules.donation;
    const soundPreset = hasVoiceAudio
      ? 'custom-voice'
      : meme
        ? meme.soundPreset
        : 'ca-ching';

    const item: ModerationItem = {
      id: generateId('mod'),
      type: 'donation',
      platform: 'pix',
      paymentMethod: 'pix',
      senderName: pending.senderName,
      message: pending.message,
      amountBrl: pending.amountBrl,
      amountUsd: pending.amountUsd,
      pixEndToEndId: `MP-${pending.paymentId}`,
      memeId: meme?.id,
      memeTitle: meme?.title,
      memeImageUrl: meme?.imageUrl,
      gifId: gif?.id,
      gifTitle: gif?.title,
      gifStickerKey: gif?.stickerKey,
      gifCustomUrl: gif?.customUrl,
      audioDataUrl: pending.audioDataUrl,
      audioDurationSec: pending.audioDurationSec,
      soundPreset,
      animationPreset: rule.animationPreset,
      status: canAutoApprove ? 'played' : 'pending',
      createdAt: new Date().toISOString(),
      moderatedAt: canAutoApprove ? new Date().toISOString() : undefined,
    };

    if (state.platformStats.length > 0) {
      state.platformStats[0].donationsUsdToday = Number(
        (state.platformStats[0].donationsUsdToday + pending.amountUsd).toFixed(2),
      );
    }
    const latestMonth = state.monthlyReports[state.monthlyReports.length - 1];
    if (latestMonth) {
      latestMonth.donationsUsd = Number(
        (latestMonth.donationsUsd + pending.amountUsd).toFixed(2),
      );
      latestMonth.pixBrl = Number(
        ((latestMonth.pixBrl ?? 0) + pending.amountBrl).toFixed(2),
      );
    }

    state.moderationQueue.unshift(item);
    persistState();

    broadcast({ type: 'moderation:queued', payload: item });
    broadcast({ type: 'stats:updated', payload: state.platformStats });

    if (canAutoApprove && rule.enabled) {
      broadcast({ type: 'alert:trigger', payload: item });
    }

    console.log(
      `[Pix] Doação confirmada: ${pending.senderName} R$ ${pending.amountBrl.toFixed(2)} → ${item.status}`,
    );
  }

  app.post('/api/pix/create', async (req: Request, res: Response) => {
    try {
      if (!process.env.MP_ACCESS_TOKEN?.trim()) {
        res.status(503).json({
          error:
            'Pix ainda não configurado. Defina MP_ACCESS_TOKEN no .env com o Access Token do Mercado Pago.',
        });
        return;
      }

      const state = getState();
      const body = req.body as {
        senderName?: string;
        message?: string;
        amountBrl?: number;
        payerEmail?: string;
        memeId?: string;
        gifId?: string;
        audioDataUrl?: string;
        audioDurationSec?: number;
      };

      const senderName = (body.senderName ?? '').trim();
      const message = (body.message ?? '').trim();
      const amountBrl = Number(body.amountBrl ?? 0);
      const payerEmail = (body.payerEmail ?? '').trim() || 'apoiador@email.com';
      const hasVoiceAudio =
        typeof body.audioDataUrl === 'string' && body.audioDataUrl.startsWith('data:audio/');

      if (senderName.length < 2 || senderName.length > 32) {
        res.status(400).json({ error: 'O nome do apoiador deve ter entre 2 e 32 caracteres.' });
        return;
      }
      if (!message && !hasVoiceAudio) {
        res.status(400).json({ error: 'Digite uma mensagem ou grave um áudio de voz.' });
        return;
      }
      if (message.length > 220) {
        res.status(400).json({ error: 'A mensagem não pode ultrapassar 220 caracteres.' });
        return;
      }
      if (!Number.isFinite(amountBrl) || amountBrl < 1) {
        res.status(400).json({ error: 'Valor mínimo do Pix é R$ 1,00.' });
        return;
      }

      const amountUsd = Number((amountBrl / 5.72).toFixed(2));

      const meme = body.memeId
        ? state.memes.find((m) => m.id === body.memeId && m.enabled)
        : undefined;
      const gif = body.gifId
        ? state.gifs.find((g) => g.id === body.gifId && g.enabled)
        : undefined;

      if (meme && amountUsd < meme.minAmountUsd) {
        res.status(400).json({
          error: `O meme "${meme.title}" exige valor mínimo de ~R$ ${(meme.minAmountUsd * 5.72).toFixed(2)}.`,
        });
        return;
      }
      if (gif && amountUsd < gif.minAmountUsd) {
        res.status(400).json({
          error: `O GIF "${gif.title}" exige valor mínimo de ~R$ ${(gif.minAmountUsd * 5.72).toFixed(2)}.`,
        });
        return;
      }

      if (hasVoiceAudio && !state.wallet.allowViewerVoiceNotes) {
        res.status(400).json({ error: 'Mensagens de voz estão desativadas pelo streamer.' });
        return;
      }

      const externalReference = generateId('pix');
      const origin = `${req.protocol}://${req.get('host')}`;
      const notificationUrl = `${origin}/api/webhooks/mercadopago`;

      const charge = await createPixCharge({
        amountBrl,
        description: `Doação Live · ${senderName} · ${state.wallet.streamerName}`,
        payerEmail,
        payerFirstName: senderName,
        externalReference,
        notificationUrl,
        expirationMinutes: 30,
      });

      const pending: PendingPixDonation = {
        paymentId: charge.paymentId,
        externalReference,
        senderName,
        message: message || (hasVoiceAudio ? '(Mensagem de voz gravada pelo viewer)' : ''),
        amountBrl,
        amountUsd,
        memeId: meme?.id,
        gifId: gif?.id,
        audioDataUrl: hasVoiceAudio ? body.audioDataUrl : undefined,
        audioDurationSec: hasVoiceAudio ? Number(body.audioDurationSec ?? 5) : undefined,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      state.pendingPixDonations = [
        pending,
        ...state.pendingPixDonations.filter((p) => p.status === 'pending').slice(0, 199),
      ];
      persistState();

      res.status(201).json({
        paymentId: charge.paymentId,
        status: charge.status,
        amountBrl: charge.amountBrl,
        qrCode: charge.qrCode,
        qrCodeBase64: charge.qrCodeBase64,
        ticketUrl: charge.ticketUrl,
        expirationDate: charge.expirationDate,
        externalReference,
      });
    } catch (err) {
      console.error('Pix create error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao criar cobrança Pix.',
      });
    }
  });

  app.get('/api/pix/status/:paymentId', async (req: Request, res: Response) => {
    try {
      const { paymentId } = req.params;
      const state = getState();
      const local = state.pendingPixDonations.find((p) => p.paymentId === paymentId);

      if (!process.env.MP_ACCESS_TOKEN?.trim()) {
        res.json({
          paymentId,
          status: local?.status ?? 'unknown',
          localOnly: true,
        });
        return;
      }

      const remote = await getPixPaymentStatus(paymentId);

      if (local && remote.status === 'approved' && local.status !== 'approved') {
        await fulfillPixDonation(local, remote.paidAt);
      } else if (local && remote.status !== 'pending' && local.status === 'pending') {
        local.status =
          remote.status === 'approved'
            ? 'approved'
            : remote.status === 'cancelled' || remote.status === 'rejected'
              ? 'rejected'
              : remote.status === 'expired'
                ? 'expired'
                : local.status;
        persistState();
      }

      res.json({
        paymentId: remote.paymentId,
        status: remote.status,
        statusDetail: remote.statusDetail,
        amountBrl: remote.amountBrl,
        paidAt: remote.paidAt,
        fulfilled: local?.status === 'approved',
      });
    } catch (err) {
      console.error('Pix status error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao consultar status Pix.',
      });
    }
  });

  app.post('/api/webhooks/mercadopago', async (req: Request, res: Response) => {
    res.status(200).send('OK');

    try {
      const body = req.body as {
        type?: string;
        action?: string;
        data?: { id?: string | number };
      };

      const paymentId = body.data?.id != null ? String(body.data.id) : null;
      if (!paymentId || !process.env.MP_ACCESS_TOKEN?.trim()) return;

      const remote = await getPixPaymentStatus(paymentId);
      const state = getState();
      const local = state.pendingPixDonations.find((p) => p.paymentId === paymentId);

      if (remote.status === 'approved' && local && local.status !== 'approved') {
        await fulfillPixDonation(local, remote.paidAt);
      }
    } catch (err) {
      console.error('Webhook Mercado Pago error:', err);
    }
  });
}
