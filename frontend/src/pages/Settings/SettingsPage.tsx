import { useEffect, useRef, useState } from "react";
import FormFooter from "@/components/ui/FormFooter";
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
import type { SettingsProblem } from "./types";
import { prepareForSave, validateSection } from "./utils";
import { MOCK_SETTINGS } from "@/data/mocks";

// Placeholder data — replace with GET /api/settings.
const INITIAL_SETTINGS = MOCK_SETTINGS;

function SettingsPage() {
  // What the server has, and what the admin is editing. Each section saves on its own.
  const [saved, setSaved] = useState<Settings>(INITIAL_SETTINGS);
  const [draft, setDraft] = useState<Settings>(INITIAL_SETTINGS);
  // The open section lives in the URL (?section=channels), so it can be linked to and survives a refresh.
  const [sectionParam, setSectionParam] = useSearchParamState(SECTION_PARAM);
  const section = SECTIONS.find((s) => s.key === sectionParam) ?? SECTIONS[0];
  const [problem, setProblem] = useState<SettingsProblem | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  // Bumped on save and reset so fields with their own state (e.g. a secret in Replace mode) start over.
  const [version, setVersion] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const activeTabRef = useRef<HTMLButtonElement>(null);

  const isDirty = (key: SettingsSection) =>
    JSON.stringify(draft[key]) !== JSON.stringify(saved[key]);
  const anyDirty = SECTIONS.some(({ key }) => isDirty(key));

  // Warn before closing or reloading the tab with unsaved changes in any section.
  // Leaving through the app's own links isn't caught: that needs react-router's useBlocker,
  // which only works with a data router (createBrowserRouter), not <BrowserRouter>.
  useEffect(() => {
    if (!anyDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  // On phones the section strip scrolls sideways; keep the open section's tab in view.
  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [section.key]);

  // After a failed save, move focus to the field that needs fixing.
  useEffect(() => {
    if (!problem?.field) return;
    formRef.current
      ?.querySelector<HTMLElement>(
        `[data-field="${problem.field}"] :is(input, select, textarea, button)`,
      )
      ?.focus();
  }, [problem]);

  function update<K extends SettingsSection>(key: K, value: Settings[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setProblem(null);
    setJustSaved(false);
  }

  function openSection(key: SettingsSection) {
    setSectionParam(key);
    setProblem(null);
    setJustSaved(false);
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateSection(section.key, draft);
    if (found) {
      setProblem(found);
      return;
    }
    // TODO: PUT /api/settings/{section} with draft[section.key]; new secrets are sent once here.
    const next = prepareForSave(section.key, draft, saved);
    setSaved(next);
    setDraft((current) => ({ ...current, [section.key]: next[section.key] }));
    setVersion((v) => v + 1);
    setJustSaved(true);
  }

  function handleReset() {
    setDraft((current) => ({ ...current, [section.key]: saved[section.key] }));
    setVersion((v) => v + 1);
    setProblem(null);
    setJustSaved(false);
  }

  function renderSection() {
    const invalidField = problem?.field ?? null;
    switch (section.key) {
      case "general":
        return (
          <GeneralSection
            value={draft.general}
            invalidField={invalidField}
            onChange={(v) => update("general", v)}
          />
        );
      case "orders":
        return (
          <OrdersSection
            value={draft.orders}
            invalidField={invalidField}
            onChange={(v) => update("orders", v)}
            // The saved currency: fees are in what prices currently use, not an unsaved pick.
            currency={saved.general.currency}
          />
        );
      case "inventory":
        return (
          <InventorySection
            value={draft.inventory}
            invalidField={invalidField}
            onChange={(v) => update("inventory", v)}
          />
        );
      case "channels":
        return (
          <ChannelsSection
            value={draft.channels}
            saved={saved.channels}
            onChange={(v) => update("channels", v)}
          />
        );
      case "ai":
        return (
          <AISection value={draft.ai} invalidField={invalidField} onChange={(v) => update("ai", v)} />
        );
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

      {/* Phones: the sections are a scrollable tab strip above the form. md and up: a side nav. */}
      <div className="flex flex-col flex-1 min-h-0 gap-4 md:flex-row">
        <nav
          aria-label="Settings sections"
          className="p-2 overflow-x-auto bg-white rounded-lg shadow shrink-0 md:w-60 md:overflow-x-visible md:overflow-y-auto"
        >
          <ul className="flex gap-1 md:flex-col">
            {SECTIONS.map(({ key, label, icon: Icon }) => {
              const isActive = key === section.key;
              return (
                <li key={key} className="shrink-0">
                  <button
                    ref={isActive ? activeTabRef : undefined}
                    type="button"
                    onClick={() => openSection(key)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex w-full items-center gap-2 md:gap-3 px-3 py-2 text-sm whitespace-nowrap rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? "bg-blue-50 font-medium text-gray-900"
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
          ref={formRef}
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden bg-white rounded-lg shadow"
        >
          <header className="px-4 py-3 border-b border-gray-200 sm:px-6 sm:py-4 shrink-0">
            <h2 className="text-lg font-semibold text-gray-900">{section.label}</h2>
            <p className="text-sm text-gray-500">{section.description}</p>
          </header>

          <div
            key={`${section.key}-${version}`}
            className="flex-1 min-h-0 px-4 overflow-y-auto sm:px-6"
          >
            {renderSection()}
          </div>

          <FormFooter
            submitLabel="Save changes"
            onReset={handleReset}
            disabled={!sectionDirty}
            error={problem?.message}
            status={
              justSaved ? (
                <span className="text-green-700">Changes saved.</span>
              ) : sectionDirty ? (
                "Unsaved changes"
              ) : (
                ""
              )
            }
          />
        </form>
      </div>
    </div>
  );
}

export default SettingsPage;
