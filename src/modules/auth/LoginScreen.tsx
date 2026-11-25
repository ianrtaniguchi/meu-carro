import React, { useState } from 'react';
import {
  AlertCircle,
  Car as CarIcon,
  HardDrive,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import {
  getFirebaseServices,
  googleProvider,
} from '../../firebase/firebaseConfig';

interface LoginScreenProps {
  onContinueLocalOnly: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onContinueLocalOnly,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapFirebaseAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code ?? '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
        return 'E-mail ou senha incorretos, ou esta conta não está cadastrada.';
      case 'auth/invalid-email':
        return 'Formato de e-mail inválido.';
      case 'auth/too-many-requests':
        return 'Muitas tentativas. Aguarde alguns instantes e tente novamente.';
      case 'auth/popup-closed-by-user':
        return 'O login com Google foi fechado antes de concluir.';
      case 'auth/unauthorized-domain':
        return 'Domínio não autorizado no Firebase Auth. Adicione ianrtaniguchi.github.io (ou localhost) em Authentication > Settings > Authorized domains.';
      default:
        return err instanceof Error ? err.message : 'Não foi possível entrar.';
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const services = getFirebaseServices();
    if (!services) {
      setError('Firebase não configurado.');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(services.auth, email.trim(), password);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    const services = getFirebaseServices();
    if (!services) {
      setError('Firebase não configurado.');
      return;
    }

    setLoading(true);
    try {
      await signInWithPopup(services.auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      // Fallback para redirect em WebViews/PWA restritos se popup for bloqueado
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(services.auth, googleProvider);
        return;
      }
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gh-bg text-gh-text flex flex-col justify-center px-4 py-8 safe-top safe-bottom-nav">
      <div className="mx-auto w-full max-w-sm space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-gh-border bg-gh-surface text-gh-blue shadow-sm">
            <CarIcon className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-gh-text">Meu Carro</h1>
          <p className="text-xs text-gh-muted">
            Acesse sua conta para sincronizar seus registros com o Firebase
          </p>
        </div>

        <div className="rounded-2xl border border-gh-border bg-gh-surface p-5 space-y-4 shadow-lg">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-gh-red/50 bg-gh-red/10 p-3 text-xs text-gh-red">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gh-muted" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-gh-border bg-gh-bg pl-9 pr-3 py-3 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gh-muted" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-gh-border bg-gh-bg pl-9 pr-3 py-3 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gh-greenBtn py-3.5 px-4 text-sm font-bold text-white shadow-sm active:scale-95 disabled:opacity-50 transition"
            >
              <LogIn className="h-4 w-4" />
              {loading ? 'Entrando...' : 'Entrar com E-mail e Senha'}
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-gh-border" />
            <span className="flex-shrink mx-3 text-[11px] text-gh-muted uppercase">
              ou
            </span>
            <div className="flex-grow border-t border-gh-border" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-gh-border bg-gh-elevated py-3 px-4 text-sm font-semibold text-gh-text hover:border-gh-blue active:scale-95 disabled:opacity-50 transition"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24">
              <path
                fill="#58a6ff"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#3fb950"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#d29922"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#f85149"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Entrar com Google
          </button>

          <div className="flex items-center gap-2 rounded-lg bg-gh-bg/60 px-3 py-2 text-[11px] text-gh-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-gh-green" />
            <span>
              Acesso restrito a contas já cadastradas no projeto. Sessão mantida automaticamente no iPhone.
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onContinueLocalOnly}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-gh-border/70 bg-transparent py-2.5 px-4 text-xs font-medium text-gh-muted hover:text-gh-text transition"
        >
          <HardDrive className="h-3.5 w-3.5" />
          Usar apenas armazenamento local (sem nuvem)
        </button>
      </div>
    </div>
  );
};
