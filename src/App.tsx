import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './api';
import { SITE_THEMES } from './themes';
import type {
  CalendarEvent,
  Course,
  Instructor,
  MediaItem,
  SiteSettings,
  StoreProduct,
  UserPublic,
} from './types';
import { AuthModal } from './components/AuthModal';
import { PublicFooter, PublicHeader, type PublicPageId } from './components/PublicHeaderFooter';
import {
  ArmariaPage,
  CalendarPage,
  ContactPage,
  CoursesPage,
  HomePage,
  InfrastructurePage,
  InstructorsPage,
  MediaPage,
  StorePage,
} from './pages/PublicPages';
import { AdminPortal, type PortalData } from './portal/AdminPortal';

interface PublicBootstrap {
  needsAdminClaim: boolean;
  settings: SiteSettings;
  instructors: Instructor[];
  courses: Course[];
  calendarEvents: CalendarEvent[];
  storeProducts: StoreProduct[];
  mediaItems: MediaItem[];
}

export default function App() {
  const [publicData, setPublicData] = useState<PublicBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<PublicPageId>('inicio');
  const [viewMode, setViewMode] = useState<'public' | 'portal'>('public');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [portalData, setPortalData] = useState<PortalData | null>(null);

  const fetchPublic = useCallback(async () => {
    try {
      const data = await apiRequest<PublicBootstrap>('/api/public/bootstrap');
      if (!data || !data.settings) {
        throw new Error('Resposta incompleta do servidor Casamata.');
      }
      setPublicData({
        needsAdminClaim: Boolean(data.needsAdminClaim),
        settings: data.settings,
        instructors: Array.isArray(data.instructors) ? data.instructors : [],
        courses: Array.isArray(data.courses) ? data.courses : [],
        calendarEvents: Array.isArray(data.calendarEvents) ? data.calendarEvents : [],
        storeProducts: Array.isArray(data.storeProducts) ? data.storeProducts : [],
        mediaItems: Array.isArray(data.mediaItems) ? data.mediaItems : [],
      });
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao conectar com o servidor Casamata.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPortal = useCallback(async () => {
    const summary = await apiRequest<PortalData>('/api/portal/summary');
    setPortalData(summary);
    setCurrentUser(summary.user);
    // Keep public site theme and lists live-synchronized
    await fetchPublic();
  }, [fetchPublic]);

  useEffect(() => {
    fetchPublic();
  }, [fetchPublic]);

  const activeThemeId = publicData?.settings?.activeTheme || 'padrao';
  const theme = SITE_THEMES[activeThemeId] || SITE_THEMES.padrao;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme.isDark);
  }, [theme.isDark]);

  const handleNavigate = (page: PublicPageId) => {
    setActivePage(page);
    setViewMode('public');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = async (user: UserPublic) => {
    setCurrentUser(user);
    setAuthModalOpen(false);
    await fetchPortal();
    setViewMode('portal');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setPortalData(null);
    setViewMode('public');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F6F7] text-neutral-700 text-sm">
        Carregando sistema Casamata Clube de Tiro e Caça...
      </div>
    );
  }

  if (loadError || !publicData) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#F6F6F7] text-neutral-900 space-y-4">
        <h1 className="font-display text-3xl font-bold">Casamata Clube de Tiro e Caça</h1>
        <p className="text-sm text-neutral-600">{loadError || 'Não foi possível carregar os dados iniciais.'}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            fetchPublic();
          }}
          className="px-4 py-2 rounded-lg bg-[#C95B2B] text-white text-sm font-semibold cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (viewMode === 'portal' && currentUser && portalData) {
    return (
      <AdminPortal
        theme={theme}
        data={portalData}
        onRefresh={fetchPortal}
        onGoToPublicSite={() => setViewMode('public')}
        onLogout={handleLogout}
      />
    );
  }

  const sharedProps = {
    theme,
    settings: publicData.settings,
    instructors: publicData.instructors,
    courses: publicData.courses,
    calendarEvents: publicData.calendarEvents,
    storeProducts: publicData.storeProducts,
    mediaItems: publicData.mediaItems,
    onNavigate: handleNavigate,
    onRefreshPublic: fetchPublic,
  };

  return (
    <div
      className="min-h-screen flex flex-col transition-colors duration-200"
      style={{ backgroundColor: theme.pageBg, color: theme.textPrimary }}
    >
      <PublicHeader
        theme={theme}
        activePage={activePage}
        onNavigate={handleNavigate}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenPortal={async () => {
          await fetchPortal();
          setViewMode('portal');
        }}
      />

      <main className="flex-1">
        {activePage === 'inicio' && <HomePage {...sharedProps} />}
        {activePage === 'instrutores' && <InstructorsPage {...sharedProps} />}
        {activePage === 'cursos' && <CoursesPage {...sharedProps} />}
        {activePage === 'calendario' && <CalendarPage {...sharedProps} />}
        {activePage === 'armaria' && <ArmariaPage {...sharedProps} />}
        {activePage === 'midias' && <MediaPage {...sharedProps} />}
        {activePage === 'infraestrutura' && <InfrastructurePage {...sharedProps} />}
        {activePage === 'loja' && <StorePage {...sharedProps} />}
        {activePage === 'contato' && <ContactPage {...sharedProps} />}
      </main>

      <PublicFooter
        theme={theme}
        settings={publicData.settings}
        onNavigate={handleNavigate}
        onOpenAuth={() => (currentUser ? setViewMode('portal') : setAuthModalOpen(true))}
      />

      <AuthModal
        open={authModalOpen}
        needsAdminClaim={publicData.needsAdminClaim}
        theme={theme}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
