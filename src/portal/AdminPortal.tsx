import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  ClipboardList,
  CreditCard,
  Database,
  ExternalLink,
  FileCode,
  Globe,
  LayoutDashboard,
  LogOut,
  Package,
  Palette,
  ShoppingBag,
  Trash2,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import { apiRequest, formatCurrency } from '../api';
import type { ThemeConfig } from '../themes';
import {
  ALL_ROLES,
  type CalendarEvent,
  type Comanda,
  type CompetitionResult,
  type ConsumptionItem,
  type ContactMessage,
  type Course,
  type CourseEnrollment,
  type EcommerceOrder,
  type GunsmithOrder,
  type GunsmithSchedule,
  type Habitualidade,
  type Instructor,
  type MediaItem,
  type MemberDocument,
  type PaymentConfig,
  type SiteSettings,
  type StockEntry,
  type StoreProduct,
  type SupportTicket,
  type UserPublic,
  type UserRole,
} from '../types';
import { getDefaultPaymentConfig } from '../ecommerceUtils';
import { CasamataLogo } from '../components/CasamataLogo';
import { ComandasModule } from './ComandasModule';
import { ArmariaModule } from './ArmariaModule';
import {
  CalendarCoursesPanel,
  StoreSalesPanel,
  ThemesMarketingPanel,
  UsersAccessPanel,
} from './MarketingStoreUsersModules';
import { FiliadoSupportModule } from './FiliadoSupportModule';
import { SiteContentAdminModule } from './SiteContentAdminModule';
import { MaterialsServicesModule } from './MaterialsServicesModule';
import { PaymentSettingsModule } from './PaymentSettingsModule';
import { EcommerceOrdersModule } from './EcommerceOrdersModule';

export interface PortalData {
  user: UserPublic;
  settings: SiteSettings;
  users: UserPublic[];
  comandas: Comanda[];
  consumptionItems: ConsumptionItem[];
  stockEntries: StockEntry[];
  storeProducts: StoreProduct[];
  calendarEvents: CalendarEvent[];
  courses: Course[];
  courseEnrollments: CourseEnrollment[];
  instructors: Instructor[];
  mediaItems: MediaItem[];
  gunsmithSchedules: GunsmithSchedule[];
  gunsmithOrders: GunsmithOrder[];
  competitionResults: CompetitionResult[];
  habitualidades: Habitualidade[];
  supportTickets: SupportTicket[];
  documents: MemberDocument[];
  contactMessages: ContactMessage[];
  paymentConfig?: PaymentConfig | null;
  ecommerceOrders?: EcommerceOrder[];
}

type PortalSectionId =
  | 'resumo'
  | 'conteudo'
  | 'materiais'
  | 'comandas'
  | 'filiado'
  | 'armaria'
  | 'loja'
  | 'pedidos'
  | 'pagamentos'
  | 'temas'
  | 'calendario'
  | 'usuarios';

interface AdminPortalProps {
  theme: ThemeConfig;
  data: PortalData;
  onRefresh: () => Promise<void>;
  onGoToPublicSite: () => void;
  onLogout: () => void;
}

export function AdminPortal({
  theme,
  data,
  onRefresh,
  onGoToPublicSite,
  onLogout,
}: AdminPortalProps) {
  const realUser = data.user;
  const isRealAdmin = realUser.roles.includes('administrador');

  // Optional view-filter for Administrators so they can inspect each role's exact workspace
  const [simulatedRole, setSimulatedRole] = useState<UserRole | 'all'>('all');
  const [confirmDeleteContactId, setConfirmDeleteContactId] = useState<string | null>(null);

  const effectiveRoles: UserRole[] = useMemo(() => {
    if (isRealAdmin && simulatedRole !== 'all') {
      return [simulatedRole];
    }
    return realUser.roles;
  }, [isRealAdmin, simulatedRole, realUser.roles]);

  const hasRole = (...allowed: UserRole[]) =>
    effectiveRoles.includes('administrador') || effectiveRoles.some((r) => allowed.includes(r));

  const navItems = useMemo(() => {
    const list: {
      id: PortalSectionId;
      label: string;
      icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    }[] = [
      { id: 'resumo', label: 'Visão Geral', icon: LayoutDashboard },
    ];
    if (hasRole('administrador')) {
      list.push({ id: 'conteudo', label: 'Site, Infra & Instrutores', icon: Globe });
    } else if (hasRole('instrutor')) {
      list.push({ id: 'conteudo', label: 'Corpo Técnico Casamata', icon: Globe });
    }
    if (hasRole('instrutor', 'armeiro')) {
      list.push({ id: 'materiais', label: 'Materiais e Serviços', icon: Package });
    }
    if (hasRole('recepcao', 'instrutor', 'armeiro', 'venda', 'filiado')) {
      list.push({
        id: 'comandas',
        label: !hasRole('recepcao', 'instrutor', 'armeiro', 'venda')
          ? 'Meu Perfil & Comandas'
          : 'Comandas & Consumo',
        icon: ClipboardList,
      });
    }
    if (hasRole('filiado', 'recepcao', 'instrutor', 'marketing')) {
      list.push({ id: 'filiado', label: 'Filiado, Provas & Chamados', icon: Award });
    }
    if (hasRole('armeiro')) {
      list.push({ id: 'armaria', label: 'Armaria & Estoque de Peças', icon: Wrench });
    }
    if (hasRole('venda', 'recepcao')) {
      list.push({
        id: 'loja',
        label: hasRole('venda') ? 'Loja Virtual (Vendas)' : 'Produtos Loja & Armaria',
        icon: ShoppingBag,
      });
    }
    if (hasRole('venda', 'recepcao', 'filiado', 'consumidor')) {
      list.push({
        id: 'pedidos',
        label: hasRole('venda', 'recepcao') ? 'Pedidos E-Commerce' : 'Meus Pedidos & Rastreio',
        icon: Truck,
      });
    }
    if (hasRole('administrador')) {
      list.push({
        id: 'pagamentos',
        label: 'Pagamentos & Mercado Pago',
        icon: CreditCard,
      });
    }
    if (hasRole('marketing')) {
      list.push({ id: 'temas', label: 'Temas & Lobo Mascote', icon: Palette });
    }
    if (hasRole('marketing', 'recepcao')) {
      list.push({ id: 'calendario', label: 'Calendário, Cursos & Mídias', icon: Calendar });
    }
    if (hasRole('administrador', 'recepcao', 'marketing')) {
      list.push({
        id: 'usuarios',
        label: hasRole('administrador')
          ? 'Usuários & Perfis'
          : hasRole('recepcao')
            ? 'Filiados (Cadastro & Edição)'
            : 'Cadastro de Filiados',
        icon: Users,
      });
    }
    return list;
  }, [effectiveRoles]);

  const [activeSection, setActiveSection] = useState<PortalSectionId>('resumo');

  // Keep active section valid when switching simulated view
  const safeSection: PortalSectionId = navItems.some((i) => i.id === activeSection)
    ? activeSection
    : 'resumo';

  const openComandasCount = data.comandas.filter((c) => c.status !== 'fechada').length;
  const totalRevenueClosed = data.comandas
    .filter((c) => c.status === 'fechada')
    .reduce((acc, c) => acc + c.total, 0);
  const openTicketsCount = data.supportTickets.filter((t) => t.status !== 'resolvido').length;
  const activeGunsmithCount = data.gunsmithOrders.filter((o) => o.status !== 'Entregue').length;

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }}
    >
      {/* Left Sidebar (260px) */}
      <aside
        className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col justify-between"
        style={{ backgroundColor: theme.footerBg, borderColor: 'rgba(255,255,255,0.08)', color: '#F3F4F6' }}
      >
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between">
            <CasamataLogo compact className="text-white" />
          </div>

          {/* Authenticated User Summary */}
          <div className="p-3 rounded-lg bg-white/5 border border-white/10 space-y-1">
            <div className="text-xs font-semibold truncate">{realUser.nome}</div>
            <div className="text-[11px] text-neutral-400 truncate">{realUser.email}</div>
            <div className="text-[11px] pt-1" style={{ color: theme.accent }}>
              {realUser.roles.map((r) => ALL_ROLES.find((ar) => ar.id === r)?.label || r).join(' · ')}
            </div>
          </div>

          {/* Admin Role Preview Filter */}
          {isRealAdmin && (
            <div className="space-y-1">
              <label className="block text-[11px] text-neutral-400 font-medium">
                Visão do Painel (Admin)
              </label>
              <select
                value={simulatedRole}
                onChange={(e) => setSimulatedRole(e.target.value as UserRole | 'all')}
                className="w-full px-2.5 py-1.5 rounded-md bg-neutral-900 border border-white/15 text-xs text-white"
              >
                <option value="all">Administrador (Todos os Módulos)</option>
                <option value="filiado">Visão: Filiado</option>
                <option value="consumidor">Visão: Consumidor (Loja)</option>
                <option value="recepcao">Visão: Recepção</option>
                <option value="instrutor">Visão: Instrutor</option>
                <option value="armeiro">Visão: Armeiro</option>
                <option value="venda">Visão: Venda</option>
                <option value="marketing">Visão: Marketing</option>
              </select>
            </div>
          )}

          {/* Sidebar Nav */}
          <nav className="space-y-1" aria-label="Módulos administrativos">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = safeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left"
                  style={{
                    backgroundColor: active ? theme.accent : 'transparent',
                    color: active ? '#FFFFFF' : '#D1D5DB',
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={onGoToPublicSite}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/15 text-white cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Ver Site Público
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-neutral-300 hover:bg-white/5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair do Portal
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Breadcrumb Bar */}
        <header
          className="h-14 border-b px-6 flex items-center justify-between gap-4 shrink-0"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div className="text-xs font-medium truncate" style={{ color: theme.textMuted }}>
            Portal Casamata /{' '}
            <strong style={{ color: theme.textPrimary }}>
              {navItems.find((i) => i.id === safeSection)?.label}
            </strong>
          </div>
          <div className="text-xs font-mono-num" style={{ color: theme.textMuted }}>
            Tema ativo: <strong style={{ color: theme.accent }}>{theme.shortLabel}</strong>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {safeSection === 'resumo' && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-4xl font-extrabold" style={{ color: theme.textPrimary }}>
                    Bem-vindo, {realUser.nome}
                  </h1>
                  <p className="text-sm mt-1" style={{ color: theme.textMuted }}>
                    Selecione qualquer módulo no menu lateral para operar o Casamata Clube de Tiro e Caça.
                  </p>
                </div>
                {isRealAdmin && (
                  <div className="flex flex-wrap items-center gap-2 self-start">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ filename: string; sql: string }>('/api/admin/mysql-script');
                        const blob = new Blob([res.sql], { type: 'application/sql;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = res.filename;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: theme.accent }}
                    >
                      <Database className="w-4 h-4" />
                      Baixar Script MySQL (.sql)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ filename: string; sql: string }>('/api/admin/mysql-migration-script');
                        const blob = new Blob([res.sql], { type: 'application/sql;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = res.filename;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap"
                      style={{
                        borderColor: theme.accent,
                        backgroundColor: theme.surfaceBg,
                        color: theme.accent,
                      }}
                    >
                      <Database className="w-4 h-4" />
                      Baixar Migração SQL (.sql)
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ filename: string; content: string }>('/api/admin/env-template');
                        const blob = new Blob([res.content], { type: 'text/plain;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = res.filename;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap"
                      style={{
                        borderColor: theme.surfaceBorder,
                        backgroundColor: theme.surfaceBg,
                        color: theme.textPrimary,
                      }}
                    >
                      <FileCode className="w-4 h-4" />
                      Baixar Modelo .env
                    </button>
                  </div>
                )}
              </div>

              {/* Clean Metric Grid */}
              {effectiveRoles.length === 1 && effectiveRoles[0] === 'consumidor' ? (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border"
                  style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.surfaceBorder }}
                >
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Total de Compras</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.accent }}>
                      {(data.ecommerceOrders || []).length}
                    </div>
                  </div>
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Pedidos em Andamento</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                      {(data.ecommerceOrders || []).filter((o) => o.status !== 'entregue' && o.status !== 'cancelado').length}
                    </div>
                  </div>
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Pedidos Entregues</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                      {(data.ecommerceOrders || []).filter((o) => o.status === 'entregue').length}
                    </div>
                  </div>
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Total Investido</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                      {formatCurrency(
                        (data.ecommerceOrders || [])
                          .filter((o) => o.status !== 'cancelado')
                          .reduce((acc, o) => acc + o.total, 0)
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border"
                  style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.surfaceBorder }}
                >
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Comandas Abertas</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.accent }}>
                      {openComandasCount}
                    </div>
                  </div>
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Total em Comandas Fechadas</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                      {formatCurrency(totalRevenueClosed)}
                    </div>
                  </div>
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Chamados em Aberto</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                      {openTicketsCount}
                    </div>
                  </div>
                  <div className="p-5" style={{ backgroundColor: theme.surfaceBg }}>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Armas na Armaria</div>
                    <div className="font-mono-num text-3xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                      {activeGunsmithCount}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Module Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {navItems
                  .filter((i) => i.id !== 'resumo')
                  .map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveSection(item.id)}
                        className="text-left rounded-xl border p-5 transition-colors cursor-pointer hover:opacity-95"
                        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                      >
                        <Icon className="w-5 h-5 mb-3" style={{ color: theme.accent }} />
                        <div className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                          {item.label}
                        </div>
                        <div className="text-xs mt-1" style={{ color: theme.textMuted }}>
                          Abrir módulo operacional →
                        </div>
                      </button>
                    );
                  })}
              </div>

              {/* Recent Public Contact Messages for Reception / Marketing */}
              {data.contactMessages.length > 0 && hasRole('recepcao', 'marketing') && (
                <div
                  className="rounded-xl border p-5 space-y-3"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                >
                  <h3 className="font-display text-xl font-bold">Mensagens Recentes do Fale Conosco</h3>
                  <div className="divide-y text-xs" style={{ borderColor: theme.surfaceBorder }}>
                    {data.contactMessages.slice(0, 10).map((m) => (
                      <div key={m.id} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold">
                            {m.nome} ({m.email}) — {m.assunto}
                          </div>
                          <div style={{ color: theme.textMuted }}>{m.mensagem}</div>
                        </div>
                        {hasRole('administrador') && (
                          confirmDeleteContactId === m.id ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/contact-messages/${m.id}`, { method: 'DELETE' });
                                  setConfirmDeleteContactId(null);
                                  await onRefresh();
                                }}
                                className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteContactId(null)}
                                className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                                style={{ borderColor: theme.surfaceBorder }}
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteContactId(m.id)}
                              aria-label="Excluir mensagem"
                              className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {safeSection === 'conteudo' && hasRole('administrador', 'instrutor') && (
            <SiteContentAdminModule
              theme={theme}
              settings={data.settings}
              instructors={data.instructors}
              instructorOnlyMode={!hasRole('administrador')}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'materiais' && hasRole('instrutor', 'armeiro') && (
            <MaterialsServicesModule
              theme={theme}
              effectiveRoles={effectiveRoles}
              consumptionItems={data.consumptionItems}
              stockEntries={data.stockEntries || []}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'comandas' && (
            <ComandasModule
              theme={theme}
              currentUser={realUser}
              effectiveRoles={effectiveRoles}
              users={data.users}
              comandas={data.comandas}
              consumptionItems={data.consumptionItems}
              storeProducts={data.storeProducts}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'filiado' && (
            <FiliadoSupportModule
              theme={theme}
              currentUser={realUser}
              effectiveRoles={effectiveRoles}
              users={data.users}
              results={data.competitionResults}
              habitualidades={data.habitualidades}
              tickets={data.supportTickets}
              documents={data.documents}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'armaria' && (
            <ArmariaModule
              theme={theme}
              isAdmin={hasRole('administrador')}
              orders={data.gunsmithOrders}
              schedules={data.gunsmithSchedules}
              storeProducts={data.storeProducts}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'loja' && (
            <StoreSalesPanel
              theme={theme}
              storeProducts={data.storeProducts}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'pedidos' && (
            <EcommerceOrdersModule
              theme={theme}
              orders={data.ecommerceOrders || []}
              canManageOrders={hasRole('venda', 'recepcao')}
              isAdmin={hasRole('administrador')}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'pagamentos' && hasRole('administrador') && (
            <PaymentSettingsModule
              theme={theme}
              paymentConfig={data.paymentConfig || getDefaultPaymentConfig()}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'temas' && (
            <ThemesMarketingPanel
              theme={theme}
              settings={data.settings}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'calendario' && (
            <CalendarCoursesPanel
              theme={theme}
              isAdmin={hasRole('administrador')}
              canManageCoursesAndMedia={hasRole('marketing')}
              calendarEvents={data.calendarEvents}
              courses={data.courses}
              courseEnrollments={data.courseEnrollments}
              instructors={data.instructors}
              mediaItems={data.mediaItems}
              onRefresh={onRefresh}
            />
          )}

          {safeSection === 'usuarios' && (
            <UsersAccessPanel
              theme={theme}
              isAdmin={hasRole('administrador')}
              canEditFiliados={hasRole('administrador', 'recepcao')}
              currentUserId={realUser.id}
              users={data.users}
              onRefresh={onRefresh}
            />
          )}
        </main>
      </div>
    </div>
  );
}
