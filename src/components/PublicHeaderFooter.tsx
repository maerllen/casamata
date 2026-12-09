import React, { useState } from 'react';
import { ChevronDown, Lock, Mail, MapPin, Menu, Phone, Shield, X } from 'lucide-react';
import { apiRequest } from '../api';
import type { ThemeConfig } from '../themes';
import type { SiteSettings, UserPublic } from '../types';
import { CasamataLogo } from './CasamataLogo';

export type PublicPageId =
  | 'inicio'
  | 'instrutores'
  | 'cursos'
  | 'calendario'
  | 'armaria'
  | 'midias'
  | 'infraestrutura'
  | 'loja'
  | 'contato';

interface PublicHeaderProps {
  theme: ThemeConfig;
  activePage: PublicPageId;
  onNavigate: (page: PublicPageId) => void;
  currentUser: UserPublic | null;
  cartCount?: number;
  onOpenAuth: () => void;
  onOpenPortal: () => void;
}

const PRIMARY_NAV: { id: PublicPageId; label: string }[] = [
  { id: 'cursos', label: 'Cursos' },
  { id: 'calendario', label: 'Calendário' },
  { id: 'armaria', label: 'Armaria' },
  { id: 'loja', label: 'Loja Virtual' },
];

const CLUB_SUBMENU: { id: PublicPageId; label: string }[] = [
  { id: 'inicio', label: 'Página Inicial' },
  { id: 'instrutores', label: 'Instrutores' },
  { id: 'infraestrutura', label: 'Infraestrutura' },
  { id: 'midias', label: 'Mídias' },
  { id: 'contato', label: 'Fale Conosco' },
];

export function PublicHeader({
  theme,
  activePage,
  onNavigate,
  currentUser,
  cartCount = 0,
  onOpenAuth,
  onOpenPortal,
}: PublicHeaderProps) {
  const [clubMenuOpen, setClubMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isClubChildActive = CLUB_SUBMENU.some((i) => i.id === activePage && i.id !== 'inicio');

  return (
    <header
      className="sticky top-0 z-40 transition-colors duration-200 border-b no-print"
      style={{
        backgroundColor: theme.headerBg,
        color: theme.headerText,
        borderColor: 'rgba(255,255,255,0.12)',
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand */}
        <button
          type="button"
          onClick={() => onNavigate('inicio')}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CasamataLogo compact />
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium" aria-label="Navegação principal">
          <div
            className="relative"
            onMouseLeave={() => setClubMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => setClubMenuOpen((o) => !o)}
              className={`inline-flex items-center gap-1 py-1 whitespace-nowrap shrink-0 transition-opacity hover:opacity-100 cursor-pointer ${
                isClubChildActive ? 'opacity-100 underline underline-offset-8' : 'opacity-90'
              }`}
            >
              O Clube
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {clubMenuOpen && (
              <div
                className="absolute left-0 top-full pt-2 w-48 z-50"
              >
                <div
                  className="rounded-lg border shadow-lg py-1.5"
                  style={{
                    backgroundColor: theme.surfaceBg,
                    borderColor: theme.surfaceBorder,
                    color: theme.textPrimary,
                  }}
                >
                  {CLUB_SUBMENU.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setClubMenuOpen(false);
                      }}
                      className="w-full text-left px-4 py-2 text-sm hover:opacity-80 transition-colors flex items-center justify-between cursor-pointer"
                      style={{
                        backgroundColor: activePage === item.id ? theme.accentSoft : 'transparent',
                        color: activePage === item.id ? theme.accent : theme.textPrimary,
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {PRIMARY_NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-1 whitespace-nowrap shrink-0 transition-opacity hover:opacity-100 cursor-pointer ${
                activePage === item.id
                  ? 'opacity-100 underline underline-offset-8 decoration-2'
                  : 'opacity-90'
              }`}
            >
              {item.id === 'loja' && cartCount > 0 ? `${item.label} (${cartCount})` : item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => onNavigate('contato')}
            className={`py-1 whitespace-nowrap shrink-0 transition-opacity hover:opacity-100 cursor-pointer ${
              activePage === 'contato'
                ? 'opacity-100 underline underline-offset-8 decoration-2'
                : 'opacity-90'
            }`}
          >
            Fale Conosco
          </button>
        </nav>

        {/* Zone 3: Single Primary CTA ("Acessar") + mobile drawer button */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <button
              type="button"
              onClick={onOpenPortal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-white text-neutral-900 hover:bg-neutral-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              Painel
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-white text-neutral-900 hover:bg-neutral-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Acessar
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Abrir menu"
            className="lg:hidden p-2 rounded-md hover:bg-white/10 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Menu */}
      {mobileOpen && (
        <div
          className="lg:hidden border-t px-4 py-3 grid grid-cols-2 gap-1.5"
          style={{ borderColor: 'rgba(255,255,255,0.16)', backgroundColor: theme.headerBg }}
        >
          {[...CLUB_SUBMENU, ...PRIMARY_NAV].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className="text-left px-3 py-2.5 rounded text-sm font-medium transition-colors"
              style={{
                backgroundColor: activePage === item.id ? 'rgba(255,255,255,0.18)' : 'transparent',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}

interface PublicFooterProps {
  theme: ThemeConfig;
  settings: SiteSettings;
  onNavigate: (page: PublicPageId) => void;
  onOpenAuth: () => void;
}

export function PublicFooter({ theme, settings, onNavigate, onOpenAuth }: PublicFooterProps) {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/public/newsletter', {
        method: 'POST',
        body: { nome, email },
      });
      setStatus('Cadastro confirmado! Você receberá nossos informativos.');
      setNome('');
      setEmail('');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Erro ao cadastrar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="mt-16 no-print">
      {/* Newsletter copper/themed strip inspired by current Casamata site */}
      <div
        className="py-10 px-4 sm:px-6 text-white"
        style={{ backgroundColor: theme.secondaryBarBg }}
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <h3 className="font-display text-2xl font-bold uppercase tracking-wide">Newsletter</h3>
            <p className="text-sm text-white/90 mt-1">
              Cadastre-se para receber calendário de provas, cursos e ofertas da loja por e-mail.
            </p>
          </div>
          <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Seu nome"
              className="px-3.5 py-2.5 rounded-md bg-white text-neutral-900 text-sm placeholder:text-neutral-500 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Seu e-mail"
              className="px-3.5 py-2.5 rounded-md bg-white text-neutral-900 text-sm placeholder:text-neutral-500 min-w-[230px] focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-md bg-neutral-900 text-white text-sm font-semibold hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Enviando...' : 'Enviar'}
            </button>
          </form>
        </div>
        {status && (
          <div className="max-w-7xl mx-auto mt-3 text-sm font-medium text-white/95">{status}</div>
        )}
      </div>

      {/* Main Dark Charcoal Footer matching current Casamata layout */}
      <div
        className="py-12 px-4 sm:px-6 text-neutral-200"
        style={{ backgroundColor: theme.footerBg }}
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-8">
          <div className="lg:col-span-2">
            <div className="text-white">
              <CasamataLogo />
            </div>
            <p className="text-sm text-neutral-400 mt-4 max-w-xs leading-relaxed">
              {settings.footerDescription ||
                'Clube de tiro esportivo, escola de formação, armaria especializada e loja técnica em Betim — Minas Gerais.'}
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-white mb-3">
              Clube
            </h4>
            <ul className="space-y-2 text-sm text-neutral-400">
              <li>
                <button type="button" onClick={() => onNavigate('instrutores')} className="hover:text-white cursor-pointer">
                  Instrutores
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('infraestrutura')} className="hover:text-white cursor-pointer">
                  Infraestrutura
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('cursos')} className="hover:text-white cursor-pointer">
                  Cursos Previstos
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('armaria')} className="hover:text-white cursor-pointer">
                  Armaria
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-white mb-3">
              Atletas & Loja
            </h4>
            <ul className="space-y-2 text-sm text-neutral-400">
              <li>
                <button type="button" onClick={() => onNavigate('calendario')} className="hover:text-white cursor-pointer">
                  Calendário Oficial
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('loja')} className="hover:text-white cursor-pointer">
                  Loja Virtual
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('midias')} className="hover:text-white cursor-pointer">
                  Mídias & Eventos
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenAuth} className="hover:text-white cursor-pointer">
                  Acessar Portal
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3 text-sm">
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-white">
              Unidade Betim · Brasil
            </h4>
            <div className="flex items-start gap-2.5 text-neutral-300">
              <Phone className="w-4 h-4 mt-0.5 shrink-0" />
              <span className="font-mono-num">{settings.clubPhone}</span>
            </div>
            <div className="flex items-start gap-2.5 text-neutral-300">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{settings.clubAddress}</span>
            </div>
            <div className="flex items-start gap-2.5 text-neutral-300">
              <Mail className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{settings.clubEmail}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div
        className="py-3.5 px-4 text-center text-xs text-white/95"
        style={{ backgroundColor: theme.secondaryBarBg }}
      >
        Todos os direitos reservados à CASAMATACLUBEDETIRO.COM.BR © {new Date().getFullYear()}
      </div>
    </footer>
  );
}
