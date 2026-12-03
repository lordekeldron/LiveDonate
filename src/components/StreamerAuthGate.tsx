import { useState } from 'react';
import { Lock, ArrowRight } from 'lucide-react';

interface StreamerAuthGateProps {
  needsSetup: boolean;
  streamerName: string;
  streamerAvatarUrl: string;
  onAuthenticated: (token: string) => void;
  onOpenPublicTip: () => void;
}

export function StreamerAuthGate({
  needsSetup,
  streamerName,
  streamerAvatarUrl,
  onAuthenticated,
  onOpenPublicTip,
}: StreamerAuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (needsSetup) {
      if (password.length < 6) {
        setError('Escolha uma senha com pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas digitadas não conferem.');
        return;
      }
    } else if (!password) {
      setError('Informe sua senha de acesso.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? ((await res.json()) as { token?: string; error?: string })
        : {};
      if (!res.ok || !data.token) {
        setError(data.error || `Não foi possível validar o acesso (HTTP ${res.status}).`);
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Falha de comunicação com o servidor.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#121824] p-7 space-y-6">
        <div className="flex items-center gap-4">
          <img
            src={streamerAvatarUrl}
            alt={streamerName}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover border border-emerald-500/40 shrink-0"
          />
          <div>
            <p className="text-xs font-medium text-emerald-400">Área Restrita ao Streamer</p>
            <h1 className="text-xl font-bold text-white">{streamerName}</h1>
          </div>
        </div>

        <div>
          <h2 className="text-base font-semibold text-white">
            {needsSetup ? 'Configure sua Senha de Acesso' : 'Entrar no Painel do Streamer'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {needsSetup
              ? 'Crie a senha privada que protege a moderação, carteiras, chave Pix e bot da sua live.'
              : 'Digite sua senha de streamer para gerenciar alertas, doações e chat.'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="streamer-password" className="block text-xs font-medium text-slate-400 mb-1.5">
              {needsSetup ? 'Nova senha (mín. 6 caracteres)' : 'Senha do Streamer'}
            </label>
            <input
              id="streamer-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
              placeholder="••••••••"
              className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {needsSetup && (
            <div>
              <label htmlFor="streamer-password-confirm" className="block text-xs font-medium text-slate-400 mb-1.5">
                Confirmar senha
              </label>
              <input
                id="streamer-password-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="••••••••"
                className="w-full rounded-lg bg-[#0B0F17] border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            <Lock className="w-4 h-4" />
            {submitting
              ? 'Validando...'
              : needsSetup
                ? 'Salvar Senha e Entrar'
                : 'Desbloquear Painel'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs">
          <span className="text-slate-500">É um espectador querendo apoiar?</span>
          <button
            type="button"
            onClick={onOpenPublicTip}
            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium"
          >
            Ir para Doação
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
