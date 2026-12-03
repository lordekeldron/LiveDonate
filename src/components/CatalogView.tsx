import { useState } from 'react';
import { Plus, Trash2, Volume2, Mic, Sparkles, ImagePlus } from 'lucide-react';
import type {
  AnimatedGifItem,
  AnimatedStickerKey,
  MemeItem,
  SoundPreset,
  WalletConfig,
} from '../shared/types.ts';
import { AnimatedSticker } from './AnimatedSticker.tsx';
import { playPresetSound } from '../utils/soundEngine.ts';

interface CatalogViewProps {
  memes: MemeItem[];
  gifs: AnimatedGifItem[];
  wallet: WalletConfig;
  onUpdateWallet: (wallet: WalletConfig) => Promise<void>;
  onAddMeme: (meme: Omit<MemeItem, 'id' | 'usageCount'>) => Promise<string | null>;
  onToggleMeme: (meme: MemeItem) => Promise<void>;
  onDeleteMeme: (id: string) => Promise<void>;
  onAddGif: (gif: Omit<AnimatedGifItem, 'id' | 'usageCount'>) => Promise<string | null>;
  onToggleGif: (gif: AnimatedGifItem) => Promise<void>;
  onDeleteGif: (id: string) => Promise<void>;
}

const PRESET_MEME_IMAGES = [
  { label: 'Foguete Stonks', url: '/src/assets/images/meme_stonks_rocket_1796140414863.jpg' },
  { label: 'Troféu GG', url: '/src/assets/images/meme_gg_trophy_1796140416328.jpg' },
  { label: 'Café Turbo', url: '/src/assets/images/meme_clutch_espresso_1796140416204.jpg' },
  { label: 'Buzina Festa', url: '/src/assets/images/meme_airhorn_party_1796140415816.jpg' },
];

const STICKER_KEYS: { key: AnimatedStickerKey; label: string }[] = [
  { key: 'dancing-frog', label: 'Sapo Dançando' },
  { key: 'rocket-moon', label: 'Foguete Lua' },
  { key: 'pixel-coins', label: 'Moedas Pixel' },
  { key: 'hype-train', label: 'Trem do Hype' },
  { key: 'party-cat', label: 'Gato Disco' },
  { key: 'gg-fireworks', label: 'Fogos GG' },
];

export function CatalogView({
  memes,
  gifs,
  wallet,
  onUpdateWallet,
  onAddMeme,
  onToggleMeme,
  onDeleteMeme,
  onAddGif,
  onToggleGif,
  onDeleteGif,
}: CatalogViewProps) {
  const [memeTitle, setMemeTitle] = useState('');
  const [memeCategory, setMemeCategory] = useState<'meme' | 'audio'>('meme');
  const [memeImage, setMemeImage] = useState(PRESET_MEME_IMAGES[0].url);
  const [memeSound, setMemeSound] = useState<SoundPreset>('airhorn');
  const [memeMinUsd, setMemeMinUsd] = useState(2);
  const [memeError, setMemeError] = useState<string | null>(null);

  const [gifTitle, setGifTitle] = useState('');
  const [gifSticker, setGifSticker] = useState<AnimatedStickerKey>('dancing-frog');
  const [gifCustomUrl, setGifCustomUrl] = useState('');
  const [gifMinUsd, setGifMinUsd] = useState(1);
  const [gifError, setGifError] = useState<string | null>(null);

  async function handleCreateMeme(e: React.FormEvent) {
    e.preventDefault();
    setMemeError(null);
    const err = await onAddMeme({
      title: memeTitle,
      category: memeCategory,
      imageUrl: memeImage,
      soundPreset: memeSound,
      minAmountUsd: memeMinUsd,
      enabled: true,
    });
    if (err) {
      setMemeError(err);
    } else {
      setMemeTitle('');
    }
  }

  async function handleCreateGif(e: React.FormEvent) {
    e.preventDefault();
    setGifError(null);
    const err = await onAddGif({
      title: gifTitle,
      stickerKey: gifSticker,
      customUrl: gifCustomUrl.trim() || undefined,
      minAmountUsd: gifMinUsd,
      enabled: true,
    });
    if (err) {
      setGifError(err);
    } else {
      setGifTitle('');
      setGifCustomUrl('');
    }
  }

  function handleLocalMemeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMemeImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-6">
      {/* Viewer Voice Notes Configuration */}
      <section className="rounded-xl border border-slate-800 bg-[#121824] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
            <Mic className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Áudios de Voz Gravados pelos Viewers
            </h2>
            <p className="mt-0.5 text-sm text-slate-400">
              Permita que apoiadores gravem mensagens falando no microfone diretamente na página de doação.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={wallet.allowViewerVoiceNotes}
              onChange={(e) =>
                onUpdateWallet({ ...wallet, allowViewerVoiceNotes: e.target.checked })
              }
              className="w-4 h-4 accent-emerald-500"
            />
            Permitir áudio de voz
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            Duração máx:
            <select
              value={wallet.maxVoiceSeconds}
              onChange={(e) =>
                onUpdateWallet({ ...wallet, maxVoiceSeconds: Number(e.target.value) })
              }
              className="rounded-md bg-[#0B0F17] border border-slate-700 px-2 py-1 text-xs font-mono text-slate-100"
            >
              <option value={10}>10s</option>
              <option value={15}>15s</option>
              <option value={30}>30s</option>
            </select>
          </label>
        </div>
      </section>

      {/* Memes & Funny Audio Catalog */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#121824] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Catálogo de Memes & Áudios Engraçados ({memes.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Defina seus memes exclusivos e o valor mínimo em USD para cada efeito na live.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {memes.map((meme) => (
              <div
                key={meme.id}
                className="p-3.5 rounded-xl bg-[#0E1420] border border-slate-800 flex items-center gap-3.5"
              >
                <img
                  src={meme.imageUrl || PRESET_MEME_IMAGES[0].url}
                  alt={meme.title}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-lg object-cover border border-slate-700 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{meme.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {meme.category === 'audio' ? 'Áudio' : 'Meme'} · Mín.{' '}
                    <span className="font-mono text-emerald-400">${meme.minAmountUsd.toFixed(2)}</span>
                    {' · '}
                    <span className="font-mono">{meme.usageCount}x</span>
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => playPresetSound(meme.soundPreset)}
                      className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Tocar
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleMeme(meme)}
                      className={`text-xs px-2 py-0.5 rounded ${
                        meme.enabled
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {meme.enabled ? 'Ativo' : 'Oculto'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMeme(meme.id)}
                      aria-label={`Excluir meme ${meme.title}`}
                      className="ml-auto text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Add Meme Form */}
          <form onSubmit={handleCreateMeme} className="pt-4 border-t border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-white">Adicionar novo Meme ou Áudio</h3>
            {memeError && <p className="text-xs text-rose-400">{memeError}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={memeTitle}
                onChange={(e) => setMemeTitle(e.target.value)}
                aria-label="Nome do meme ou áudio"
                placeholder="Ex: Risada do Chaves / Bora Bill"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              />
              <select
                value={memeCategory}
                onChange={(e) => setMemeCategory(e.target.value as 'meme' | 'audio')}
                aria-label="Tipo do item"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                <option value="meme">Meme Visual + Som</option>
                <option value="audio">Áudio Engraçado</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={memeSound}
                onChange={(e) => setMemeSound(e.target.value as SoundPreset)}
                aria-label="Efeito sonoro do meme"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                <option value="ca-ching">Ca-ching (Donate SFX)</option>
                <option value="airhorn">Buzina de Festa</option>
                <option value="cash-register">Caixa Registradora</option>
                <option value="bruh-bass">Grave Impacto</option>
                <option value="fanfare">Fanfarra Vitória</option>
                <option value="coin-chime">Moeda Arcade</option>
              </select>

              <select
                value={memeImage}
                onChange={(e) => setMemeImage(e.target.value)}
                aria-label="Arte do meme"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                {PRESET_MEME_IMAGES.map((img) => (
                  <option key={img.url} value={img.url}>
                    {img.label}
                  </option>
                ))}
              </select>

              <input
                type="number"
                step="0.5"
                min={0.5}
                value={memeMinUsd}
                onChange={(e) => setMemeMinUsd(Number(e.target.value))}
                aria-label="Valor mínimo em USD"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer">
                <ImagePlus className="w-4 h-4 text-emerald-400" />
                Enviar imagem própria (PNG/JPG/GIF)
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLocalMemeUpload}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar ao Catálogo
              </button>
            </div>
          </form>
        </section>

        {/* Animated GIFs Catalog */}
        <section className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#121824] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">
              GIFs Animados ({gifs.length})
            </h2>
          </div>

          <div className="space-y-3">
            {gifs.map((gif) => (
              <div
                key={gif.id}
                className="p-3 rounded-xl bg-[#0E1420] border border-slate-800 flex items-center gap-3"
              >
                <AnimatedSticker
                  stickerKey={gif.stickerKey}
                  customUrl={gif.customUrl}
                  title={gif.title}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{gif.title}</p>
                  <p className="text-xs text-slate-400">
                    Mín. <span className="font-mono text-emerald-400">${gif.minAmountUsd.toFixed(2)}</span>
                    {' · '}
                    <span className="font-mono">{gif.usageCount}x</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleGif(gif)}
                  className={`text-xs px-2 py-1 rounded ${
                    gif.enabled
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {gif.enabled ? 'Ativo' : 'Oculto'}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteGif(gif.id)}
                  aria-label={`Remover GIF ${gif.title}`}
                  className="p-1.5 text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateGif} className="pt-4 border-t border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-white">Novo GIF Animado</h3>
            {gifError && <p className="text-xs text-rose-400">{gifError}</p>}
            <input
              type="text"
              value={gifTitle}
              onChange={(e) => setGifTitle(e.target.value)}
              aria-label="Título do GIF animado"
              placeholder="Ex: Dancinha da Vitória"
              className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={gifSticker}
                onChange={(e) => setGifSticker(e.target.value as AnimatedStickerKey)}
                aria-label="Animação base do GIF"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                {STICKER_KEYS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.5"
                min={0.5}
                value={gifMinUsd}
                onChange={(e) => setGifMinUsd(Number(e.target.value))}
                aria-label="Valor mínimo em USD para o GIF"
                className="rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <input
              type="url"
              value={gifCustomUrl}
              onChange={(e) => setGifCustomUrl(e.target.value)}
              aria-label="URL externa de GIF opcional"
              placeholder="URL externa de GIF opcional (https://...)"
              className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar GIF Animado
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
