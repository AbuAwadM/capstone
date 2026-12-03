import { LogOut, Store, X } from "lucide-react";
import { NavLink, useNavigate } from "react-router";
import { navLinks } from "@/constants/navLinks";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/routes/paths";

interface SidebarProps {
  /** Called after a link is followed, so the mobile drawer can close. */
  onNavigate?: () => void;
  /** Shows a close button; set when the sidebar is inside the mobile drawer. */
  onClose?: () => void;
  className?: string;
}

const itemClassName =
  "flex items-center gap-3 px-3 py-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <Store size={24} strokeWidth={1.5} aria-hidden="true" className="text-gray-900" />
      <span className="text-xl font-bold tracking-tight text-gray-900">OmniShop</span>
    </div>
  );
}

function Sidebar({ onNavigate, onClose, className = "" }: SidebarProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  function handleLogout() {
    logout();
    navigate(PATHS.login, { replace: true });
  }

  return (
    <aside className={`flex flex-col h-full w-64 p-4 bg-white border-r border-gray-200 ${className}`}>
      <div className="flex items-center justify-between px-3 py-2 mb-6">
        <Brand />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="p-1 -mr-1 text-gray-500 rounded-md hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto">
        <ul className="space-y-1">
          {navLinks.map((link) => (
            <li key={link.to}>
              <NavLink
                to={link.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `${itemClassName} ${
                    isActive
                      ? "bg-blue-50 font-medium text-gray-900"
                      : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                  }`
                }
              >
                <link.icon size={20} strokeWidth={1.5} aria-hidden="true" />
                {link.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="pt-4 mt-4 border-t border-gray-200">
        {user && (
          <p className="px-3 mb-2 text-sm text-gray-500 truncate">
            Signed in as <span className="font-medium text-gray-900">{user.username}</span>
          </p>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className={`${itemClassName} w-full text-gray-600 hover:bg-gray-100 hover:text-gray-900`}
        >
          <LogOut size={20} strokeWidth={1.5} aria-hidden="true" />
          Log out
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
