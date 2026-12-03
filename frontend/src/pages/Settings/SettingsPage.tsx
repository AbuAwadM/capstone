import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import dummySettings from "@/data/dummySettings.json";
import { useSearchParamState } from "@/hooks/useSearchParamState";
import type { Settings, SettingsSection } from "@/types/settings";
import AISection from "./Components/AISection";
import ChannelsSection from "./Components/ChannelsSection";
import GeneralSection from "./Components/GeneralSection";
import InventorySection from "./Components/InventorySection";
import NotificationsSection from "./Components/NotificationsSection";
import OrdersSection from "./Components/OrdersSection";
import PermissionsSection from "./Components/PermissionsSection";
import { SECTION_PARAM, SECTIONS } from "./constants";
import { afterSave, validateSection } from "./utils";

// Placeholder data — replace with GET /api/settings.
const INITIAL_SETTINGS = dummySettings as Settings;

function SettingsPage() {
  // What the server has, and what the admin is editing. Each section saves on its own.
  const [saved, setSaved] = useState<Settings>(INITIAL_SETTINGS);
  const [draft, setDraft] = useState<Settings>(INITIAL_SETTINGS);
  // The open section lives in the URL (?section=channels), so it can be linked to and survives a refresh.
  const [sectionParam, setSectionParam] = useSearchParamState(SECTION_PARAM);
  const section = SECTIONS.find((s) => s.key === sectionParam) ?? SECTIONS[0];
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  // Bumped on save and reset so fields with their own state (e.g. a secret in Replace mode) start over.
  const [version, setVersion] = useState(0);

  const isDirty = (key: SettingsSection) =>
    JSON.stringify(draft[key]) !== JSON.stringify(saved[key]);
  const anyDirty = SECTIONS.some(({ key }) => isDirty(key));

  // Warn before closing or reloading the tab with unsaved changes in any section.
  useEffect(() => {
    if (!anyDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  function update<K extends SettingsSection>(key: K, value: Settings[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
    setJustSaved(false);
  }

  function openSection(key: SettingsSection) {
    setSectionParam(key);
    setError(null);
    setJustSaved(false);
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validateSection(section.key, draft);
    if (problem) {
      setError(problem);
      return;
    }
    // TODO: PUT /api/settings/{section} with draft[section.key]; new secrets are sent once here.
    const next = afterSave(draft[section.key]);
    setSaved((current) => ({ ...current, [section.key]: next }));
    setDraft((current) => ({ ...current, [section.key]: next }));
    setVersion((v) => v + 1);
    setJustSaved(true);
  }

  function handleReset() {
    setDraft((current) => ({ ...current, [section.key]: saved[section.key] }));
    setVersion((v) => v + 1);
    setError(null);
    setJustSaved(false);
  }

  function renderSection() {
    switch (section.key) {
      case "general":
        return <GeneralSection value={draft.general} onChange={(v) => update("general", v)} />;
      case "orders":
        return (
          <OrdersSection
            value={draft.orders}
            onChange={(v) => update("orders", v)}
            // The saved currency: fees are in what prices currently use, not an unsaved pick.
            currency={saved.general.currency}
          />
        );
      case "inventory":
        return <InventorySection value={draft.inventory} onChange={(v) => update("inventory", v)} />;
      case "channels":
        return <ChannelsSection value={draft.channels} onChange={(v) => update("channels", v)} />;
      case "ai":
        return <AISection value={draft.ai} onChange={(v) => update("ai", v)} />;
      case "notifications":
        return (
          <NotificationsSection
            value={draft.notifications}
            onChange={(v) => update("notifications", v)}
          />
        );
      case "permissions":
        return (
          <PermissionsSection value={draft.permissions} onChange={(v) => update("permissions", v)} />
        );
    }
  }

  const sectionDirty = isDirty(section.key);

  return (
    <div className="flex flex-col h-full gap-4 p-4">
      <h1 className="shrink-0 text-3xl font-bold tracking-tight text-gray-900">Settings</h1>

      <div className="flex flex-1 min-h-0 gap-4">
        <nav
          aria-label="Settings sections"
          className="w-60 p-2 overflow-y-auto bg-white rounded-lg shadow shrink-0"
        >
          <ul className="space-y-1">
            {SECTIONS.map(({ key, label, icon: Icon }) => {
              const isActive = key === section.key;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => openSection(key)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? "bg-blue-50 font-medium text-black"
                        : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                    }`}
                  >
                    <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                    <span className="flex-1 text-left">{label}</span>
                    {isDirty(key) && (
                      <>
                        <span aria-hidden="true" className="w-2 h-2 bg-amber-500 rounded-full" />
                        <span className="sr-only">(unsaved changes)</span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-w-0 overflow-hidden bg-white rounded-lg shadow"
        >
          <header className="px-6 py-4 border-b border-gray-200 shrink-0">
            <h2 className="text-lg font-semibold text-gray-900">{section.label}</h2>
            <p className="text-sm text-gray-500">{section.description}</p>
          </header>

          <div key={`${section.key}-${version}`} className="flex-1 min-h-0 px-6 overflow-y-auto">
            {renderSection()}
          </div>

          <footer className="flex items-center justify-between gap-3 px-6 py-3 border-t border-gray-200 shrink-0">
            <p
              role={error ? "alert" : "status"}
              className={`text-sm ${error ? "text-red-600" : justSaved ? "text-green-700" : "text-gray-500"}`}
            >
              {error ?? (justSaved ? "Changes saved." : sectionDirty ? "Unsaved changes" : "")}
            </p>
            <div className="flex gap-2">
              <Button type="button" color="clear" onClick={handleReset}>
                Reset
              </Button>
              <Button type="submit">Save changes</Button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}

export default SettingsPage;
