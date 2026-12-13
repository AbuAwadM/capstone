import { Store } from "lucide-react";
import { NavLink, useNavigate } from "react-router";
import Avatar from "@/components/ui/Avatar";
import { useAuth } from "@/hooks/useAuth";
import { navLinks } from "../../../constants/navLinks";
import { canOpen } from "../../../routes/access";
import { PATHS } from "../../../routes/paths";

const ROLE_LABELS = { admin: "Admin", agent: "Agent" };

function Sidebar() {
  const navigate = useNavigate();
  const { agent, logout } = useAuth();

  // Only the pages this agent may open (see routes/access.ts).
  const links = agent ? navLinks.filter((link) => canOpen(agent, `/${link.key}`)) : [];

  async function handleLogout() {
    await logout();
    navigate(PATHS.login, { replace: true });
  }

  return (
    <aside className="flex flex-col w-64 bg-white border-r border-gray-200 p-4">
      <div className="flex items-center gap-3 px-3 py-2 mb-6">
        <Store size={24} strokeWidth={1.5} className="text-black" />
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">
          Omnishop
        </h1>
      </div>
      <ul className="flex-1 space-y-1">
        {links.map((link) => (
          <li key={link.key}>
            <NavLink
              to={`/${link.key}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 text-lg rounded-lg transition-colors ${
                  isActive
                    ? "bg-blue-50 font-medium text-black"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                }`
              }
            >
              <link.icon size={22} strokeWidth={1.5} />
              {link.label}
            </NavLink>
          </li>
        ))}
      </ul>

      {agent && (
        <div className="flex items-center gap-3 px-3 py-2 mb-1 border-t border-gray-200 pt-3">
          <Avatar name={agent.name} src={agent.profilePictureUrl} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{agent.name}</p>
            <p className="text-xs text-gray-500">{ROLE_LABELS[agent.role]}</p>
          </div>
        </div>
      )}
      <button
        type="button"
        className="px-3 py-2 text-lg text-left text-gray-600 rounded-lg transition-colors hover:bg-gray-100 hover:text-gray-900"
        onClick={handleLogout}
      >
        Log out
      </button>
    </aside>
  );
}

export default Sidebar;
