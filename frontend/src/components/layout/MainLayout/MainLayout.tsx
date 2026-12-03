import { Suspense, useState } from "react";
import { Menu } from "lucide-react";
import { Outlet, useLocation } from "react-router";
import ErrorBoundary from "../ErrorBoundary";
import Drawer from "@/components/ui/Drawer";
import { MEDIA, useMediaQuery } from "@/hooks/useMediaQuery";
import Sidebar, { Brand } from "../Sidebar";

// The frame shared by every signed-in page. From lg up the Sidebar sits on the left;
// below that a top bar opens it as a drawer.
function MainLayout() {
  const isDesktop = useMediaQuery(MEDIA.lg);
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = () => setNavOpen(false);
  // A new page starts with a fresh error boundary, so one crash doesn't stick across navigation.
  const { pathname } = useLocation();

  return (
    <div className="flex flex-col h-dvh overflow-hidden lg:flex-row">
      {isDesktop ? (
        <Sidebar className="shrink-0" />
      ) : (
        <>
          <header className="flex items-center h-14 gap-2 px-2 bg-white border-b border-gray-200 shrink-0">
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
              aria-expanded={navOpen}
              className="p-2 text-gray-700 rounded-md hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Menu size={22} aria-hidden="true" />
            </button>
            <Brand />
          </header>
          <Drawer open={navOpen} label="Navigation" side="left" className="w-64" onClose={closeNav}>
            <Sidebar onNavigate={closeNav} onClose={closeNav} />
          </Drawer>
        </>
      )}
      <main className="flex-1 min-h-0 overflow-hidden bg-gray-100">
        <ErrorBoundary key={pathname}>
          {/* Pages are loaded on demand (see AppRouter); show nothing for the brief load. */}
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

export default MainLayout;
