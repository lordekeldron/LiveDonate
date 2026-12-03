import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Play,
  Trash2,
  Send,
  Volume2,
  CheckCircle2,
  Upload,
  Copy,
  Check,
  QrCode,
  Coins,
} from 'lucide-react';
import {
  convertBrlToUsd,
  convertStablecoinToUsd,
  convertUsdToBrl,
  generatePixPayload,
} from '../shared/alertsAndAnalytics.ts';
import type {
  CryptoNetwork,
  ModerationItem,
  PaymentMethod,
  PublicTipConfig,
  Stablecoin,
} from '../shared/types.ts';
import { AnimatedSticker } from './AnimatedSticker.tsx';
import { playPresetSound } from '../utils/soundEngine.ts';

export function ViewerTipPage() {
  const [config, setConfig] = useState<PublicTipConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [senderName, setSenderName] = useState('');
  const [message, setMessage] = useState('');
  const [stablecoin, setStablecoin] = useState<Stablecoin>('USDC');
  const [network, setNetwork] = useState<CryptoNetwork>('Base');
  const [amountToken, setAmountToken] = useState<number>(10);
  const [amountBrl, setAmountBrl] = useState<number>(20);
  const [selectedMemeId, setSelectedMemeId] = useState<string>('');
  const [selectedGifId, setSelectedGifId] = useState<string>('');
  const [copiedField, setCopiedField] = useState<'pix' | 'wallet' | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ item: ModerationItem; autoTriggered: boolean } | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    fetch('/api/public/tip-config')
      .then(async (res) => {
        if (!res.ok) throw new Error('Falha ao carregar dados de doação');
        return (await res.json()) as PublicTipConfig;
      })
      .then((data) => {
        if (!active) return;
        setConfig(data);
        if (!data.wallet.pixEnabled) {
          setPaymentMethod('crypto');
        }
        if (data.wallet.acceptedCoins.length > 0) {
          setStablecoin(data.wallet.acceptedCoins[0]);
        }
        if (data.wallet.acceptedNetworks.length > 0) {
          setNetwork(data.wallet.acceptedNetworks[0]);
        }
      })
      .catch(() => {
        if (active) setLoadError('Não foi possível carregar a página de doação no momento.');
      });

    return () => {
      active = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
        <div className="rounded-xl border border-slate-800 bg-[#121824] p-6 text-center max-w-md">
          <p className="text-sm text-rose-300">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
        <p className="text-sm text-slate-400">Carregando página de doação...</p>
      </div>
    );
  }

  const { wallet, memes: enabledMemes, gifs: enabledGifs } = config;
  const amountUsd =
    paymentMethod === 'pix'
      ? convertBrlToUsd(amountBrl)
      : convertStablecoinToUsd(stablecoin, amountToken);
  const equivalentBrl = paymentMethod === 'pix' ? amountBrl : convertUsdToBrl(amountUsd);

  const activeCryptoAddress =
    network === 'Solana' ? wallet.solanaAddress.trim() : wallet.evmAddress.trim();
  const pixCopiaCola = wallet.pixKey.trim()
    ? generatePixPayload({
        pixKey: wallet.pixKey,
        merchantName: wallet.streamerName,
        merchantCity: wallet.pixMerchantCity,
        amountBrl,
      })
    : '';

  function copyText(kind: 'pix' | 'wallet', value: string) {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setCopiedField(kind);
    setTimeout(() => setCopiedField(null), 1800);
  }

  async function startRecording() {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Seu navegador não suporta gravação de microfone. Você pode enviar um arquivo de áudio.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setAudioDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);

      let elapsed = 0;
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordSeconds(elapsed);
        setAudioDuration(elapsed);
        if (elapsed >= wallet.maxVoiceSeconds) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setMicError('Permissão de microfone negada ou indisponível. Envie um arquivo de áudio ou texto.');
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  function handleUploadAudioFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMicError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAudioDataUrl(reader.result);
        setAudioDuration(5);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmitDonation(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/donations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod,
          senderName,
          message,
          stablecoin: paymentMethod === 'crypto' ? stablecoin : undefined,
          amountToken: paymentMethod === 'crypto' ? amountToken : undefined,
          amountBrl: paymentMethod === 'pix' ? amountBrl : undefined,
          network: paymentMethod === 'crypto' ? network : undefined,
          memeId: selectedMemeId || undefined,
          gifId: selectedGifId || undefined,
          audioDataUrl: audioDataUrl || undefined,
          audioDurationSec: audioDataUrl ? audioDuration || 5 : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erro ao confirmar doação.');
        return;
      }

      setReceipt(data);
    } catch {
      setErrorMsg('Falha de conexão com o servidor.');
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setReceipt(null);
    setMessage('');
    setAudioDataUrl(null);
    setSelectedMemeId('');
    setSelectedGifId('');
    setErrorMsg(null);
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Streamer Header Card (Viewer-only, zero admin navigation) */}
        <header className="rounded-xl border border-slate-800 bg-[#121824] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={wallet.streamerAvatarUrl}
              alt={wallet.streamerName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-emerald-500/40 shrink-0"
            />
            <div>
              <h1 className="text-xl font-bold text-white">{wallet.streamerName}</h1>
              <p className="mt-0.5 text-sm text-slate-400">
                Envie Pix ou Stablecoins com alerta animado, meme, GIF ou sua própria voz na live.
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs">
            <p className="text-slate-400">
              {paymentMethod === 'pix' ? 'Recebimento instantâneo' : `Carteira receptora (${network})`}
            </p>
            <p className="mt-0.5 font-mono text-emerald-400">
              {paymentMethod === 'pix'
                ? wallet.pixKey
                  ? 'Pix configurado'
                  : 'Chave Pix não configurada'
                : activeCryptoAddress
                  ? `${activeCryptoAddress.slice(0, 8)}...${activeCryptoAddress.slice(-6)}`
                  : 'Carteira não configurada'}
            </p>
          </div>
        </header>

        {receipt ? (
          <section className="rounded-xl border border-emerald-700/60 bg-[#121824] p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-white">
              {receipt.item.paymentMethod === 'pix'
                ? 'Doação via Pix Confirmada!'
                : `Pagamento Confirmado em ${receipt.item.network}!`}
            </h2>
            <p className="text-sm text-slate-300 max-w-md mx-auto">
              {receipt.autoTriggered
                ? 'Sua doação foi confirmada e o alerta já está sendo exibido na transmissão!'
                : 'Sua doação foi confirmada e enviada para a moderação do streamer aparecer na live.'}
            </p>
            <div className="inline-block px-4 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-300">
              {receipt.item.paymentMethod === 'pix'
                ? `R$ ${(receipt.item.amountBrl ?? 0).toFixed(2)} · Pix`
                : `${receipt.item.amountToken} ${receipt.item.stablecoin} · Tx: ${receipt.item.txHash?.slice(0, 14)}...`}
            </div>
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={resetForm}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
              >
                Enviar Nova Doação
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmitDonation} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Payment Method (Pix / Crypto), Amount, Message, Voice */}
            <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#121824] p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">
                  1. Método & Valor da Doação
                </h2>

                {wallet.pixEnabled && (
                  <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('pix')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        paymentMethod === 'pix'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Pix (R$)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('crypto')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        paymentMethod === 'crypto'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      Cripto
                    </button>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div>
                <label htmlFor="viewer-name" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Seu nick na live
                </label>
                <input
                  id="viewer-name"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Ex: LucasWeb3"
                  className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {paymentMethod === 'pix' ? (
                <>
                  <div>
                    <label htmlFor="viewer-amount-brl" className="block text-xs font-medium text-slate-400 mb-1.5">
                      Valor em Reais (R$) · ~${amountUsd.toFixed(2)} USD
                    </label>
                    <input
                      id="viewer-amount-brl"
                      type="number"
                      step="1"
                      min={1}
                      value={amountBrl}
                      onChange={(e) => setAmountBrl(Number(e.target.value))}
                      className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-emerald-400 font-semibold focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[5, 10, 20, 50, 100].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAmountBrl(val)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                          amountBrl === val
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-[#0B0F17] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        R$ {val}
                      </button>
                    ))}
                  </div>

                  {/* Real Configured Pix Key & Copia e Cola */}
                  <div className="p-3.5 rounded-xl bg-[#0E1420] border border-slate-800 space-y-2.5">
                    {wallet.pixKey.trim() ? (
                      <>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-400">Chave Pix ({wallet.pixKeyType}):</span>
                          <span className="font-mono text-slate-100 truncate">{wallet.pixKey}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('pix', pixCopiaCola || wallet.pixKey)}
                          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-emerald-300"
                        >
                          {copiedField === 'pix' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedField === 'pix' ? 'Pix Copia e Cola copiado!' : 'Copiar Pix Copia e Cola'}
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-amber-300">
                        O streamer ainda não cadastrou sua Chave Pix no painel.
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="viewer-network" className="block text-xs font-medium text-slate-400 mb-1.5">
                        Rede Blockchain
                      </label>
                      <select
                        id="viewer-network"
                        value={network}
                        onChange={(e) => setNetwork(e.target.value as CryptoNetwork)}
                        className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                      >
                        {wallet.acceptedNetworks.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="viewer-coin" className="block text-xs font-medium text-slate-400 mb-1.5">
                        Stablecoin
                      </label>
                      <select
                        id="viewer-coin"
                        value={stablecoin}
                        onChange={(e) => setStablecoin(e.target.value as Stablecoin)}
                        className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                      >
                        {wallet.acceptedCoins.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="viewer-amount" className="block text-xs font-medium text-slate-400 mb-1.5">
                      Valor ({stablecoin}) · ~R$ {equivalentBrl.toFixed(2)}
                    </label>
                    <input
                      id="viewer-amount"
                      type="number"
                      step="0.5"
                      min={0.5}
                      value={amountToken}
                      onChange={(e) => setAmountToken(Number(e.target.value))}
                      className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm font-mono text-emerald-400 font-semibold focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[2, 5, 10, 25, 50].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAmountToken(val)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                          amountToken === val
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-[#0B0F17] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {val} {stablecoin}
                      </button>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#0E1420] border border-slate-800 space-y-2">
                    {activeCryptoAddress ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-slate-200 truncate">
                          {activeCryptoAddress}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText('wallet', activeCryptoAddress)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A2234] border border-slate-700 text-xs text-emerald-300 shrink-0"
                        >
                          {copiedField === 'wallet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedField === 'wallet' ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-300">
                        O streamer ainda não cadastrou uma carteira {network} no painel.
                      </p>
                    )}
                  </div>
                </>
              )}

              <div>
                <label htmlFor="viewer-message" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Mensagem para aparecer na tela ({message.length}/220)
                </label>
                <textarea
                  id="viewer-message"
                  rows={3}
                  maxLength={220}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Escreva sua mensagem para o streamer..."
                  className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Voice Recorder for Viewers */}
              {wallet.allowViewerVoiceNotes && (
                <div className="p-4 rounded-xl bg-[#0E1420] border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Enviar Áudio Falando (máx. {wallet.maxVoiceSeconds}s)
                    </span>
                    {isRecording && (
                      <span className="font-mono text-xs text-rose-400">
                        Gravando {recordSeconds}s / {wallet.maxVoiceSeconds}s
                      </span>
                    )}
                  </div>

                  {micError && <p className="text-xs text-amber-400">{micError}</p>}

                  <div className="flex flex-wrap items-center gap-2.5">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1A2234] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                      >
                        <Mic className="w-3.5 h-3.5 text-emerald-400" />
                        Gravar Minha Voz
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                      >
                        <Square className="w-3.5 h-3.5" />
                        Parar Gravação
                      </button>
                    )}

                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 hover:border-slate-500 text-xs text-slate-300 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Enviar arquivo de áudio
                      <input
                        type="file"
                        accept="audio/*"
                        onChange={handleUploadAudioFile}
                        className="hidden"
                      />
                    </label>

                    {audioDataUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => new Audio(audioDataUrl).play()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600/20 text-emerald-300 text-xs font-medium"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Ouvir áudio
                        </button>
                        <button
                          type="button"
                          onClick={() => setAudioDataUrl(null)}
                          aria-label="Remover áudio gravado"
                          className="p-2 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Memes, Animated GIFs & Pay Button */}
            <div className="lg:col-span-6 space-y-6">
              <section className="rounded-xl border border-slate-800 bg-[#121824] p-5 space-y-4">
                <h2 className="text-base font-semibold text-white">
                  2. Escolha um Meme ou Áudio
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {enabledMemes.map((meme) => {
                    const selected = selectedMemeId === meme.id;
                    const locked = amountUsd < meme.minAmountUsd;
                    return (
                      <div
                        key={meme.id}
                        className={`p-3 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-emerald-950/40 border-emerald-500'
                            : 'bg-[#0E1420] border-slate-800 hover:border-slate-700'
                        } ${locked ? 'opacity-45' : ''}`}
                      >
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => setSelectedMemeId(selected ? '' : meme.id)}
                          className="w-full text-left flex items-center gap-2.5 disabled:cursor-not-allowed"
                        >
                          <img
                            src={meme.imageUrl}
                            alt={meme.title}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white leading-snug">{meme.title}</p>
                            <p className="font-mono text-[11px] text-emerald-400">
                              ${meme.minAmountUsd.toFixed(2)}+ (~R$ {convertUsdToBrl(meme.minAmountUsd).toFixed(0)})
                            </p>
                          </div>
                        </button>
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => playPresetSound(meme.soundPreset)}
                            aria-label={`Ouvir prévia de ${meme.title}`}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-emerald-400"
                          >
                            <Volume2 className="w-3 h-3" /> Prévia
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-xl border border-slate-800 bg-[#121824] p-5 space-y-4">
                <h2 className="text-base font-semibold text-white">
                  3. Adicionar GIF Animado
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {enabledGifs.map((gif) => {
                    const selected = selectedGifId === gif.id;
                    const locked = amountUsd < gif.minAmountUsd;
                    return (
                      <button
                        key={gif.id}
                        type="button"
                        disabled={locked}
                        onClick={() => setSelectedGifId(selected ? '' : gif.id)}
                        className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition-colors ${
                          selected
                            ? 'bg-emerald-950/40 border-emerald-500'
                            : 'bg-[#0E1420] border-slate-800 hover:border-slate-700'
                        } ${locked ? 'opacity-45 cursor-not-allowed' : ''}`}
                      >
                        <AnimatedSticker
                          stickerKey={gif.stickerKey}
                          customUrl={gif.customUrl}
                          title={gif.title}
                          size="sm"
                        />
                        <span className="text-[11px] text-slate-200 leading-tight text-center">
                          {gif.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? 'Confirmando doação...'
                  : paymentMethod === 'pix'
                    ? `Confirmar Doação via Pix (R$ ${(amountBrl || 0).toFixed(2)})`
                    : `Confirmar Pagamento (${amountToken || 0} ${stablecoin})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
