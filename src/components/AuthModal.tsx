import React, { useState } from 'react';
import { Lock, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import { apiRequest, formatCpf, formatPhone, setAuthToken } from '../api';
import type { ThemeConfig } from '../themes';
import type { UserPublic } from '../types';

interface AuthModalProps {
  open: boolean;
  needsAdminClaim: boolean;
  theme: ThemeConfig;
  initialMode?: 'login' | 'register-consumer';
  onClose: () => void;
  onAuthenticated: (user: UserPublic) => void;
}

export function AuthModal({
  open,
  needsAdminClaim,
  theme,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'claim' | 'login' | 'register'>(
    needsAdminClaim ? 'claim' : initialMode === 'register-consumer' ? 'register' : 'login'
  );
  const [nome, setNome] = useState('Maerllen Cezar de Carvalho Lima');
  const [adminCpf, setAdminCpf] = useState('733.636.421-72');
  const [email, setEmail] = useState('maerllen@gmail.com');
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Consumer registration fields
  const [regNome, setRegNome] = useState('');
  const [regCpf, setRegCpf] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regTelefone, setRegTelefone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    setMode(needsAdminClaim ? 'claim' : initialMode === 'register-consumer' ? 'register' : 'login');
    setError(null);
  }, [needsAdminClaim, open, initialMode]);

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

  const handleRegisterConsumer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regCpf.replace(/\D/g, '').length !== 11) {
      setError('Informe um CPF válido com 11 dígitos (xxx.xxx.xxx-xx).');
      return;
    }
    if (regPassword.length < 6) {
      setError('Defina uma senha com pelo menos 6 caracteres.');
      return;
    }
    if (regPassword !== regConfirm) {
      setError('As senhas informadas não coincidem.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/register-consumer', {
        method: 'POST',
        body: {
          nome: regNome,
          cpf: formatCpf(regCpf),
          email: regEmail,
          telefone: formatPhone(regTelefone),
          password: regPassword,
        },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar conta de consumidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-md rounded-xl border p-6 shadow-2xl relative my-6"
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
            {mode === 'claim' ? (
              <ShieldCheck className="w-5 h-5" />
            ) : mode === 'register' ? (
              <ShoppingBag className="w-5 h-5" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold leading-tight">
              {mode === 'claim'
                ? 'Primeiro Acesso — Administrador'
                : mode === 'register'
                  ? 'Cadastro Consumidor — Loja Virtual'
                  : 'Acessar Portal Casamata'}
            </h2>
            <p className="text-xs" style={{ color: theme.textMuted }}>
              {mode === 'claim'
                ? 'Defina o CPF e a senha inicial da conta Administradora para gerenciar todos os módulos.'
                : mode === 'register'
                  ? 'Crie sua conta exclusiva da loja para acompanhar pedidos, entregas e avaliar produtos.'
                  : 'Entre com seu CPF e senha (Filiado, Equipe ou Consumidor da Loja).'}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex gap-1 p-1 rounded-lg mb-4 border" style={{ borderColor: theme.surfaceBorder }}>
          {needsAdminClaim && (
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
          )}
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
            Já tenho conta
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className="flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer"
            style={{
              backgroundColor: mode === 'register' ? theme.accent : 'transparent',
              color: mode === 'register' ? '#FFFFFF' : theme.textMuted,
            }}
          >
            Criar conta na Loja
          </button>
        </div>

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
                onChange={(e) => setAdminCpf(formatCpf(e.target.value))}
                placeholder="xxx.xxx.xxx-xx"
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
          </form>
        ) : mode === 'register' ? (
          <form onSubmit={handleRegisterConsumer} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Nome Completo *</label>
              <input
                type="text"
                required
                value={regNome}
                onChange={(e) => setRegNome(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">CPF *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={14}
                  value={regCpf}
                  onChange={(e) => setRegCpf(formatCpf(e.target.value))}
                  placeholder="xxx.xxx.xxx-xx"
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Telefone / WhatsApp</label>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  value={regTelefone}
                  onChange={(e) => setRegTelefone(formatPhone(e.target.value))}
                  placeholder="(XX) X XXXX-XXXX"
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">E-mail *</label>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="voce@exemplo.com.br"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Senha (mín. 6) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Confirmar Senha *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regConfirm}
                  onChange={(e) => setRegConfirm(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-sm font-semibold rounded-lg text-white transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              {loading ? 'Criando conta...' : 'Criar Conta de Consumidor'}
            </button>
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
                onChange={(e) => setCpf(formatCpf(e.target.value))}
                placeholder="xxx.xxx.xxx-xx"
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
