import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './api';
import { SITE_THEMES } from './themes';
import type {
  CalendarEvent,
  Course,
  Instructor,
  MediaItem,
  PublicEcommerceConfig,
  SiteSettings,
  StoreProduct,
  UserPublic,
} from './types';
import { AuthModal } from './components/AuthModal';
import { FestiveAmbientParticles, FestiveBannerStrip } from './components/FestiveThemeDecor';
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
} from './pages/PublicPages';
import { EcommerceStorePage, getCartLineKey, type CartEntry } from './pages/EcommerceStorePage';
import { AdminPortal, type PortalData } from './portal/AdminPortal';

const CART_STORAGE_KEY = 'casamata_cart_v1';

interface PublicBootstrap {
  needsAdminClaim: boolean;
  settings: SiteSettings;
  instructors: Instructor[];
  courses: Course[];
  calendarEvents: CalendarEvent[];
  storeProducts: StoreProduct[];
  mediaItems: MediaItem[];
  ecommerceConfig?: PublicEcommerceConfig;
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
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cart, setCart] = useState<CartEntry[]>(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .filter(
              (i): i is CartEntry =>
                Boolean(i && typeof i.productId === 'string' && typeof i.quantidade === 'number' && i.quantidade > 0)
            )
            .map((i) => ({
              productId: i.productId,
              quantidade: i.quantidade,
              tamanhoSelecionado: typeof i.tamanhoSelecionado === 'string' && i.tamanhoSelecionado.trim() ? i.tamanhoSelecionado.trim() : undefined,
              corSelecionada: typeof i.corSelecionada === 'string' && i.corSelecionada.trim() ? i.corSelecionada.trim() : undefined,
            }));
        }
      }
    } catch {
      // ignore storage issues
    }
    return [];
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage issues
    }
  }, [cart]);

  const handleAddToCart = useCallback(
    (
      product: StoreProduct,
      quantidade = 1,
      variant?: { tamanhoSelecionado?: string; corSelecionada?: string }
    ) => {
      const qtyToAdd = Math.max(1, Math.floor(quantidade));
      const isService = product.categoria === 'Serviços de Armaria';
      const tamanhoSelecionado = variant?.tamanhoSelecionado?.trim() || undefined;
      const corSelecionada = variant?.corSelecionada?.trim() || undefined;
      const targetKey = getCartLineKey({ productId: product.id, tamanhoSelecionado, corSelecionada });

      setCart((prev) => {
        const totalForProduct = prev
          .filter((i) => i.productId === product.id)
          .reduce((acc, i) => acc + i.quantidade, 0);
        const existing = prev.find((i) => getCartLineKey(i) === targetKey);
        const maxStock = Math.max(1, product.estoque);
        const remainingAllowed = isService ? qtyToAdd : Math.max(0, maxStock - totalForProduct);

        if (existing) {
          const allowedIncrease = isService ? qtyToAdd : Math.min(qtyToAdd, remainingAllowed);
          if (allowedIncrease <= 0) return prev;
          return prev.map((i) =>
            getCartLineKey(i) === targetKey ? { ...i, quantidade: i.quantidade + allowedIncrease } : i
          );
        }
        const initialQty = isService ? qtyToAdd : Math.min(qtyToAdd, remainingAllowed);
        if (initialQty <= 0) return prev;
        return [...prev, { productId: product.id, quantidade: initialQty, tamanhoSelecionado, corSelecionada }];
      });
    },
    []
  );

  const handleUpdateCartQty = useCallback((lineKey: string, quantidade: number) => {
    if (quantidade <= 0) {
      setCart((prev) => prev.filter((i) => getCartLineKey(i) !== lineKey));
      return;
    }
    setCart((prev) => prev.map((i) => (getCartLineKey(i) === lineKey ? { ...i, quantidade } : i)));
  }, []);

  const handleRemoveFromCart = useCallback((lineKey: string) => {
    setCart((prev) => prev.filter((i) => getCartLineKey(i) !== lineKey));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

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
        ecommerceConfig: data.ecommerceConfig,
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

  const handleAuthenticatedInStore = async (user: UserPublic) => {
    setCurrentUser(user);
    try {
      await fetchPortal();
    } catch {
      // Keep user authenticated in store even if summary refresh retries later
    }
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
      <FestiveAmbientParticles theme={theme} />

      <PublicHeader
        theme={theme}
        activePage={activePage}
        onNavigate={handleNavigate}
        currentUser={currentUser}
        cartCount={cart.reduce((acc, i) => acc + i.quantidade, 0)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenPortal={async () => {
          await fetchPortal();
          setViewMode('portal');
        }}
      />

      <FestiveBannerStrip theme={theme} onGoToStore={() => handleNavigate('loja')} />

      <main className="flex-1">
        {activePage === 'inicio' && <HomePage {...sharedProps} />}
        {activePage === 'instrutores' && <InstructorsPage {...sharedProps} />}
        {activePage === 'cursos' && <CoursesPage {...sharedProps} />}
        {activePage === 'calendario' && <CalendarPage {...sharedProps} />}
        {activePage === 'armaria' && <ArmariaPage {...sharedProps} />}
        {activePage === 'midias' && <MediaPage {...sharedProps} />}
        {activePage === 'infraestrutura' && <InfrastructurePage {...sharedProps} />}
        {activePage === 'loja' && (
          <EcommerceStorePage
            theme={theme}
            settings={publicData.settings}
            storeProducts={publicData.storeProducts}
            ecommerceConfig={publicData.ecommerceConfig}
            currentUser={currentUser}
            cart={cart}
            onAddToCart={handleAddToCart}
            onUpdateCartQty={handleUpdateCartQty}
            onRemoveFromCart={handleRemoveFromCart}
            onClearCart={handleClearCart}
            cartDrawerOpen={cartDrawerOpen}
            onSetCartDrawerOpen={setCartDrawerOpen}
            onRefreshPublic={fetchPublic}
            onAuthenticatedInStore={handleAuthenticatedInStore}
            onOpenPortal={async () => {
              await fetchPortal();
              setViewMode('portal');
            }}
          />
        )}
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
