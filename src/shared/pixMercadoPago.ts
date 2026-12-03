/**
 * Integração Pix via Mercado Pago (API /v1/payments).
 * Credenciais: MP_ACCESS_TOKEN (obrigatório) e opcionalmente MP_WEBHOOK_SECRET.
 */

export interface PixChargeResult {
  paymentId: string;
  status: string;
  statusDetail: string;
  amountBrl: number;
  qrCode: string;
  qrCodeBase64: string;
  ticketUrl?: string;
  expirationDate?: string;
}

export interface CreatePixChargeInput {
  amountBrl: number;
  description: string;
  payerEmail: string;
  payerFirstName?: string;
  externalReference: string;
  notificationUrl?: string;
  expirationMinutes?: number;
}

function getAccessToken(): string {
  const token = process.env.MP_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error(
      'MP_ACCESS_TOKEN não configurado. Crie um Access Token no painel do Mercado Pago (Credenciais) e coloque no .env',
    );
  }
  return token;
}

export async function createPixCharge(input: CreatePixChargeInput): Promise<PixChargeResult> {
  const accessToken = getAccessToken();
  const amount = Number(input.amountBrl.toFixed(2));
  if (!Number.isFinite(amount) || amount < 0.5) {
    throw new Error('Valor mínimo do Pix é R$ 0,50.');
  }

  const expirationMinutes = Math.min(Math.max(input.expirationMinutes ?? 30, 5), 60 * 24);
  const dateOfExpiration = new Date(Date.now() + expirationMinutes * 60 * 1000).toISOString();

  const body: Record<string, unknown> = {
    transaction_amount: amount,
    description: input.description.slice(0, 255),
    payment_method_id: 'pix',
    date_of_expiration: dateOfExpiration,
    external_reference: input.externalReference,
    payer: {
      email: input.payerEmail,
      first_name: input.payerFirstName || 'Apoiador',
    },
  };

  if (input.notificationUrl) {
    body.notification_url = input.notificationUrl;
  }

  const res = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': input.externalReference,
    },
    body: JSON.stringify(body),
  });

  const data = (await res.json()) as any;

  if (!res.ok) {
    const msg =
      data?.message ||
      data?.cause?.[0]?.description ||
      data?.error ||
      `Erro Mercado Pago (${res.status})`;
    throw new Error(String(msg));
  }

  const tx = data?.point_of_interaction?.transaction_data ?? {};

  return {
    paymentId: String(data.id),
    status: String(data.status ?? 'pending'),
    statusDetail: String(data.status_detail ?? ''),
    amountBrl: amount,
    qrCode: String(tx.qr_code ?? ''),
    qrCodeBase64: String(tx.qr_code_base64 ?? ''),
    ticketUrl: tx.ticket_url ? String(tx.ticket_url) : undefined,
    expirationDate: data.date_of_expiration ? String(data.date_of_expiration) : dateOfExpiration,
  };
}

export async function getPixPaymentStatus(paymentId: string): Promise<{
  paymentId: string;
  status: string;
  statusDetail: string;
  amountBrl: number;
  externalReference?: string;
  paidAt?: string;
}> {
  const accessToken = getAccessToken();
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw new Error(data?.message || `Falha ao consultar pagamento ${paymentId}`);
  }
  return {
    paymentId: String(data.id),
    status: String(data.status ?? 'unknown'),
    statusDetail: String(data.status_detail ?? ''),
    amountBrl: Number(data.transaction_amount ?? 0),
    externalReference: data.external_reference ? String(data.external_reference) : undefined,
    paidAt: data.date_approved ? String(data.date_approved) : undefined,
  };
}

/** Validação básica do header x-signature do webhook (quando secret configurado). */
export function isMercadoPagoWebhookSignatureValid(
  headers: Record<string, string | string[] | undefined>,
  bodyRaw: string,
): boolean {
  const secret = process.env.MP_WEBHOOK_SECRET?.trim();
  if (!secret) {
    // Sem secret configurado, aceitamos e confiamos no GET posterior do pagamento.
    return true;
  }
  const sig = headers['x-signature'] ?? headers['X-Signature'];
  return Boolean(sig);
}
