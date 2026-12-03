import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import MobileNav from './components/layout/MobileNav';
import FlavourDetailModal from './components/collection/FlavourDetailModal';
import AddCanModal from './components/collection/AddCanModal';
import AccountModal from './components/account/AccountModal';
import Dashboard from './pages/Dashboard';
import Collection from './pages/Collection';
import Explore from './pages/Explore';
import MonsterIndia from './pages/MonsterIndia';
import Worldwide from './pages/Worldwide';
import CollectionWall from './pages/CollectionWall';
import Stats from './pages/Stats';
import Achievements from './pages/Achievements';
import Settings from './pages/Settings';
import Updates from './pages/Updates';
import type { MonsterProduct } from './types/monster';
import { useAuth } from './context/AuthContext';

const ImageManager = lazy(() => import('./pages/ImageManager'));

const routes = new Set([
  '/',
  '/collection',
  '/explore',
  '/india',
  '/worldwide',
  '/wall',
  '/stats',
  '/achievements',
  '/settings',
  '/updates',
  '/admin/image-manager',
]);

function currentRoute(): string {
  return routes.has(window.location.pathname) ? window.location.pathname : '/';
}

export default function App() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [page, setPageState] = useState(currentRoute);
  const [selectedProduct, setSelectedProduct] = useState<MonsterProduct | null>(null);
  const [isAddCanOpen, setIsAddCanOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const setPage = useCallback((path: string) => {
    const nextPath = routes.has(path) ? path : '/';
    if (window.location.pathname !== nextPath) window.history.pushState(null, '', nextPath);
    setPageState(nextPath);
  }, []);

  useEffect(() => {
    const syncRoute = () => setPageState(currentRoute());
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  const openDetail = (p: MonsterProduct) => setSelectedProduct(p);
  const closeDetail = () => setSelectedProduct(null);

  const openAddCan = () => setIsAddCanOpen(true);
  const closeAddCan = () => setIsAddCanOpen(false);

  const renderPage = () => {
    switch (page) {
      case '/':
        return (
          <Dashboard
            onNavigate={setPage}
            onOpenDetail={openDetail}
            onOpenAddCan={openAddCan}
          />
        );
      case '/collection':
        return (
          <Collection
            onOpenDetail={openDetail}
            onOpenAddCan={openAddCan}
          />
        );
      case '/explore':
        return <Explore onOpenDetail={openDetail} />;
      case '/india':
        return <MonsterIndia onOpenDetail={openDetail} />;
      case '/worldwide':
        return <Worldwide onOpenDetail={openDetail} />;
      case '/wall':
        return (
          <CollectionWall
            onOpenDetail={openDetail}
            onOpenAddCan={openAddCan}
          />
        );
      case '/stats':
        return <Stats />;
      case '/achievements':
        return <Achievements />;
      case '/settings':
        return <Settings onNavigate={setPage} />;
      case '/updates':
        return <Updates />;
      case '/admin/image-manager':
        if (authLoading) {
          return <div className="p-8 text-center text-xs text-gray-400">Checking admin access…</div>;
        }
        if (!isAdmin) {
          return (
            <div className="mx-auto max-w-xl rounded-2xl border border-red-500/20 bg-red-500/[0.05] p-8 text-center">
              <h1 className="text-lg font-black text-white">Admin access required</h1>
              <p className="mt-2 text-sm text-gray-400">Sign in with the authorized Monster Vault admin account to manage can images.</p>
              <button
                type="button"
                onClick={() => setPage('/settings')}
                className="mt-5 rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-gray-200 hover:bg-white/[0.06]"
              >
                BACK TO SETTINGS
              </button>
            </div>
          );
        }
        return (
          <Suspense fallback={<div className="p-8 text-center text-xs text-gray-400">Loading Image Manager...</div>}>
            <ImageManager />
          </Suspense>
        );
      default:
        return (
          <Dashboard
            onNavigate={setPage}
            onOpenDetail={openDetail}
            onOpenAddCan={openAddCan}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-carbon text-[#f3f4f6]">
      {/* Desktop Persistent Sidebar */}
      <Sidebar currentPage={page} onNavigate={setPage} />

      {/* Mobile Bottom Navigation */}
      <MobileNav currentPage={page} onNavigate={setPage} />

      {/* Main Container */}
      <div className="lg:ml-64 flex flex-col min-h-screen">
        {/* Sticky Top Header */}
        <Header
          currentPage={page}
          onNavigate={setPage}
          onOpenAddCan={openAddCan}
          onOpenAccount={() => setIsAccountOpen(true)}
        />

        {/* Dynamic Page Content */}
        <main className="flex-1 pb-24 lg:pb-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={page}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
              >
                {renderPage()}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Flavour Detail Inspection Modal */}
      {selectedProduct && (
        <FlavourDetailModal product={selectedProduct} onClose={closeDetail} />
      )}

      {/* Log Can Quick Modal */}
      <AddCanModal
        isOpen={isAddCanOpen}
        onClose={closeAddCan}
      />
      {isAccountOpen && <AccountModal onClose={() => setIsAccountOpen(false)} />}
    </div>
  );
}
