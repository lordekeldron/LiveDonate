import { useState } from 'react';
import {
  ShieldCheck,
  MessageSquare,
  Tv,
  Sparkles,
  Wallet,
  BarChart3,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { useRealtimeStore } from './hooks/useRealtimeStore.ts';
import type {
  AlertEventType,
  AlertRuleConfig,
  AnimatedGifItem,
  BotCommand,
  ChatRole,
  MemeItem,
  Platform,
  PlatformChannelConfig,
  SpamFilterConfig,
  WalletConfig,
} from './shared/types.ts';
import { ModerationView } from './components/ModerationView.tsx';
import { UnifiedChatView } from './components/UnifiedChatView.tsx';
import { AlertsStreamlabsView } from './components/AlertsStreamlabsView.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { WalletView } from './components/WalletView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { OverlayStage } from './components/OverlayStage.tsx';
import { ViewerTipPage } from './components/ViewerTipPage.tsx';

type DashboardTab =
  | 'moderation'
  | 'chat'
  | 'alerts'
  | 'catalog'
  | 'wallet'
  | 'analytics';

const NAV_ITEMS: { id: DashboardTab; label: string; icon: typeof ShieldCheck }[] = [
  { id: 'moderation', label: 'Moderação ao Vivo', icon: ShieldCheck },
  { id: 'chat', label: 'Chat & Bot', icon: MessageSquare },
  { id: 'alerts', label: 'Alertas StreamLabs', icon: Tv },
  { id: 'catalog', label: 'Memes, Áudios & GIFs', icon: Sparkles },
  { id: 'wallet', label: 'Carteira Stablecoin', icon: Wallet },
  { id: 'analytics', label: 'Relatórios Mensais', icon: BarChart3 },
];

export default function App() {
  const { state, connected, activeOverlayAlert, dismissOverlayAlert } = useRealtimeStore();

  const initialPath = typeof window !== 'undefined' ? window.location.pathname : '/';
  const initialSearch = typeof window !== 'undefined' ? window.location.search : '';

  const [route, setRoute] = useState<'dashboard' | 'tip' | 'overlay'>(
    initialPath === '/overlay'
      ? 'overlay'
      : initialPath === '/tip'
        ? 'tip'
        : 'dashboard',
  );
  const [activeTab, setActiveTab] = useState<DashboardTab>('moderation');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isOverlayPreview = initialSearch.includes('preview=1');

  function navigateTo(nextRoute: 'dashboard' | 'tip' | 'overlay') {
    setRoute(nextRoute);
    if (typeof window !== 'undefined') {
      const targetPath = nextRoute === 'dashboard' ? '/' : `/${nextRoute}`;
      window.history.pushState({}, '', targetPath);
    }
  }

  // Dedicated OBS / StreamLabs Browser Source route
  if (route === 'overlay') {
    return (
      <OverlayStage
        alert={activeOverlayAlert}
        alertRules={state.alertRules}
        standalone
        previewMode={isOverlayPreview}
      />
    );
  }

  // Dedicated Viewer Donation Page (/tip)
  if (route === 'tip') {
    return (
      <ViewerTipPage
        wallet={state.wallet}
        memes={state.memes}
        gifs={state.gifs}
        onBackToDashboard={() => navigateTo('dashboard')}
      />
    );
  }

  // API mutation helpers
  async function handleModerateAction(id: string, action: 'approve' | 'reject' | 'replay') {
    await fetch(`/api/moderation/${id}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
  }

  async function handleTriggerTestEvent(type: AlertEventType, platform: Platform) {
    await fetch('/api/events/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, platform }),
    });
  }

  async function handleSendChat(payload: {
    platform: Platform;
    username: string;
    role: ChatRole;
    message: string;
  }) {
    const res = await fetch('/api/chat/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as { filteredReason?: string };
  }

  async function handleModerateChat(id: string, action: 'delete' | 'timeout') {
    await fetch(`/api/chat/${id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
  }

  async function handleUpdateSpamFilter(config: SpamFilterConfig) {
    await fetch('/api/config/filters', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
  }

  async function handleUpdateChannels(channels: PlatformChannelConfig) {
    await fetch('/api/config/channels', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(channels),
    });
  }

  async function handleCreateCommand(cmd: Omit<BotCommand, 'id' | 'usageCount'>) {
    const res = await fetch('/api/commands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cmd),
    });
    if (!res.ok) {
      const data = await res.json();
      return (data.error as string) || 'Erro ao criar comando.';
    }
    return null;
  }

  async function handleToggleCommand(cmd: BotCommand) {
    await fetch(`/api/commands/${cmd.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !cmd.enabled }),
    });
  }

  async function handleDeleteCommand(id: string) {
    await fetch(`/api/commands/${id}`, { method: 'DELETE' });
  }

  async function handleUpdateAlertRules(rules: Record<AlertEventType, AlertRuleConfig>) {
    await fetch('/api/config/alerts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rules),
    });
  }

  async function handleUpdateWallet(wallet: WalletConfig) {
    await fetch('/api/config/wallet', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(wallet),
    });
  }

  async function handleAddMeme(meme: Omit<MemeItem, 'id' | 'usageCount'>) {
    const res = await fetch('/api/catalog/memes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(meme),
    });
    if (!res.ok) {
      const data = await res.json();
      return (data.error as string) || 'Erro ao adicionar meme.';
    }
    return null;
  }

  async function handleToggleMeme(meme: MemeItem) {
    await fetch(`/api/catalog/memes/${meme.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !meme.enabled }),
    });
  }

  async function handleDeleteMeme(id: string) {
    await fetch(`/api/catalog/memes/${id}`, { method: 'DELETE' });
  }

  async function handleAddGif(gif: Omit<AnimatedGifItem, 'id' | 'usageCount'>) {
    const res = await fetch('/api/catalog/gifs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(gif),
    });
    if (!res.ok) {
      const data = await res.json();
      return (data.error as string) || 'Erro ao adicionar GIF.';
    }
    return null;
  }

  async function handleToggleGif(gif: AnimatedGifItem) {
    await fetch(`/api/catalog/gifs/${gif.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !gif.enabled }),
    });
  }

  async function handleDeleteGif(id: string) {
    await fetch(`/api/catalog/gifs/${id}`, { method: 'DELETE' });
  }

  const pendingCount = state.moderationQueue.filter((i) => i.status === 'pending').length;
  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Moderação ao Vivo';

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-800/90 bg-[#0E131E] shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-800/90">
          <span className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
            CriptoLive
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[#161E2E]'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'moderation' && pendingCount > 0 && (
                  <span
                    className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                      active ? 'bg-emerald-700 text-white' : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/90 flex items-center gap-3">
          <img
            src={state.wallet.streamerAvatarUrl}
            alt={state.wallet.streamerName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{state.wallet.streamerName}</p>
            <p className="text-[11px] text-slate-400">
              {connected ? 'Tempo real ativo' : 'Reconectando...'}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0E131E] border-r border-slate-800 flex flex-col h-full z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="text-lg font-extrabold text-white">CriptoLive</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Fechar menu"
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:bg-[#161E2E]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-16 px-4 sm:px-8 border-b border-slate-800/90 bg-[#0B0F17] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Painel</span>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <h1 className="font-semibold text-white truncate">{activeNavLabel}</h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('tip')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Página de Doação
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'moderation' && (
            <ModerationView
              queue={state.moderationQueue}
              alertRules={state.alertRules}
              activeOverlayAlert={activeOverlayAlert}
              onDismissOverlay={dismissOverlayAlert}
              onModerateAction={handleModerateAction}
              onTriggerTestEvent={handleTriggerTestEvent}
            />
          )}

          {activeTab === 'chat' && (
            <UnifiedChatView
              messages={state.chatMessages}
              spamFilter={state.spamFilter}
              commands={state.botCommands}
              channels={state.channels}
              onSendChat={handleSendChat}
              onModerateChat={handleModerateChat}
              onUpdateSpamFilter={handleUpdateSpamFilter}
              onUpdateChannels={handleUpdateChannels}
              onCreateCommand={handleCreateCommand}
              onToggleCommand={handleToggleCommand}
              onDeleteCommand={handleDeleteCommand}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsStreamlabsView
              alertRules={state.alertRules}
              overlayToken={state.wallet.streamlabsOverlayToken}
              onUpdateAlertRules={handleUpdateAlertRules}
              onTriggerTestEvent={handleTriggerTestEvent}
            />
          )}

          {activeTab === 'catalog' && (
            <CatalogView
              memes={state.memes}
              gifs={state.gifs}
              wallet={state.wallet}
              onUpdateWallet={handleUpdateWallet}
              onAddMeme={handleAddMeme}
              onToggleMeme={handleToggleMeme}
              onDeleteMeme={handleDeleteMeme}
              onAddGif={handleAddGif}
              onToggleGif={handleToggleGif}
              onDeleteGif={handleDeleteGif}
            />
          )}

          {activeTab === 'wallet' && (
            <WalletView
              wallet={state.wallet}
              donations={state.moderationQueue}
              onUpdateWallet={handleUpdateWallet}
              onOpenTipPage={() => navigateTo('tip')}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              platformStats={state.platformStats}
              monthlyReports={state.monthlyReports}
            />
          )}
        </main>
      </div>
    </div>
  );
}
