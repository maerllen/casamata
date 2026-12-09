import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api';
import type { ThemeConfig } from '../themes';
import type { UserPublic } from '../types';

interface AuthModalProps {
  open: boolean;
  needsAdminClaim: boolean;
  theme: ThemeConfig;
  onClose: () => void;
  onAuthenticated: (user: UserPublic) => void;
}

function formatCpfInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function AuthModal({
  open,
  needsAdminClaim,
  theme,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'claim' | 'login'>(needsAdminClaim ? 'claim' : 'login');
  const [nome, setNome] = useState('Maerllen Cezar de Carvalho Lima');
  const [adminCpf, setAdminCpf] = useState('733.636.421-72');
  const [email, setEmail] = useState('maerllen@gmail.com');
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    setMode(needsAdminClaim ? 'claim' : 'login');
  }, [needsAdminClaim, open]);

  if (!open) return null;

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (adminCpf.replace(/\D/g, '').length !== 11) {
      setError('Informe um CPF válido com 11 dígitos para o administrador.');
      return;
    }
    if (password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas informadas não coincidem.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/claim-admin', {
        method: 'POST',
        body: { nome, cpf: adminCpf, email, password },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao configurar administrador.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (cpf.replace(/\D/g, '').length !== 11) {
      setError('Informe um CPF válido com 11 dígitos.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/login', {
        method: 'POST',
        body: { cpf, password },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CPF ou senha inválidos.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div
        className="w-full max-w-md rounded-xl border p-6 shadow-2xl relative"
        style={{
          backgroundColor: theme.surfaceBg,
          borderColor: theme.surfaceBorder,
          color: theme.textPrimary,
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute top-4 right-4 p-1.5 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: theme.accent }}
          >
            {mode === 'claim' ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold leading-tight">
              {mode === 'claim' ? 'Primeiro Acesso — Administrador' : 'Acessar Portal Casamata'}
            </h2>
            <p className="text-xs" style={{ color: theme.textMuted }}>
              {mode === 'claim'
                ? 'Defina o CPF e a senha inicial da conta Administradora para gerenciar todos os módulos.'
                : 'Entre com seu CPF e senha cadastrados no clube.'}
            </p>
          </div>
        </div>

        {needsAdminClaim && (
          <div className="flex gap-1 p-1 rounded-lg mb-4 border" style={{ borderColor: theme.surfaceBorder }}>
            <button
              type="button"
              onClick={() => {
                setMode('claim');
                setError(null);
              }}
              className="flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'claim' ? theme.accent : 'transparent',
                color: mode === 'claim' ? '#FFFFFF' : theme.textMuted,
              }}
            >
              Configurar Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className="flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'login' ? theme.accent : 'transparent',
                color: mode === 'login' ? '#FFFFFF' : theme.textMuted,
              }}
            >
              Já tenho senha
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-600/10 border border-red-600/30 text-red-600 dark:text-red-400 text-xs font-medium">
            {error}
          </div>
        )}

        {mode === 'claim' ? (
          <form onSubmit={handleClaim} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Nome do Administrador</label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">CPF de Acesso</label>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={14}
                value={adminCpf}
                onChange={(e) => setAdminCpf(formatCpfInput(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">E-mail de Contato</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nova Senha (mín. 6 caracteres)</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Defina uma senha segura"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Confirmar Senha</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a senha"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-sm font-semibold rounded-lg text-white transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              {loading ? 'Configurando...' : 'Ativar Conta Administradora e Entrar'}
            </button>
            <p className="text-[11px] leading-relaxed" style={{ color: theme.textMuted }}>
              Após entrar como Administrador, você terá acesso a todos os 7 perfis e poderá gerenciar CPFs e senhas de filiados e equipe.
            </p>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">CPF</label>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={14}
                value={cpf}
                onChange={(e) => setCpf(formatCpfInput(e.target.value))}
                placeholder="000.000.000-00"
                autoComplete="username"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Senha</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                autoComplete="current-password"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-sm font-semibold rounded-lg text-white transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              {loading ? 'Verificando...' : 'Entrar no Sistema'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
