# CriptoLive / LiveDonation

Sistema de **alertas de doação para stream** com:

- Página pública de doação (`/tip`) com **Pix (Mercado Pago)**
- Overlay transparente para OBS (`/overlay`)
- Fila de moderação em tempo real
- Memes, GIFs, áudio de voz do viewer
- Dashboard do streamer

## Como rodar

```bash
# Requer Bun (https://bun.sh) ou Node 20+
bun install
cp .env.example .env
# Edite o .env e coloque seu MP_ACCESS_TOKEN
bun run dev
```

Abra http://localhost:3000

| Rota | Uso |
|------|-----|
| `/` | Painel do streamer |
| `/tip` | Página de doação (Pix) |
| `/overlay` | Browser Source no OBS (fundo transparente) |

## Configurar Pix (Mercado Pago)

1. Conta em [Mercado Pago Developers](https://www.mercadopago.com.br/developers)
2. Crie uma aplicação → **Credenciais** → copie o **Access Token**
3. Coloque no `.env`:
   ```
   MP_ACCESS_TOKEN=APP_USR-...
   ```
4. Em **Webhooks**, cadastre:
   ```
   https://SEU_DOMINIO/api/webhooks/mercadopago
   ```
   Evento: **Pagamentos**
5. Em produção, use HTTPS. Localmente use ngrok/cloudflare tunnel para testar o webhook.

### Fluxo

1. Viewer preenche `/tip` e clica em **Gerar QR Code Pix**
2. Paga no app do banco
3. Webhook (ou polling) confirma → item entra na fila de moderação
4. Se auto-aprovar estiver ligado, o alerta dispara no `/overlay`

## OBS

1. Fonte → Navegador
2. URL: `https://seu-dominio/overlay`
3. Largura 800 / Altura 400 (ou o que preferir)
4. Marque “Desligar a fonte quando não estiver visível” se quiser economizar

## Scripts

- `bun run dev` — desenvolvimento (Vite + API)
- `bun run build` — build do frontend
- `bun run start` — produção (precisa do `dist/` gerado)

## Notas

- Sem `MP_ACCESS_TOKEN`, a geração de Pix retorna erro 503 (o resto do painel continua funcionando).
- Doações antigas em “stablecoin” do protótipo ainda existem no código; o fluxo principal da página `/tip` agora é **Pix**.
