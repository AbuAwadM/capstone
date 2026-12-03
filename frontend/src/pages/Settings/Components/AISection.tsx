import { Link } from "react-router";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import { PATHS } from "@/routes/paths";
import type { AIProvider, AIProviderSettings } from "@/types/settings";
import { AI_PROVIDER_OPTIONS, AI_PROVIDERS } from "../constants";
import SecretField from "./SecretField";
import SettingsGroup from "./SettingsGroup";
import type { SectionProps } from "./types";

function AISection({ value, onChange }: SectionProps<"ai">) {
  const { provider } = value;
  const current = value.providers[provider];
  const { label, keyPlaceholder, models } = AI_PROVIDERS[provider];

  function updateProvider(changes: Partial<AIProviderSettings>) {
    onChange({
      ...value,
      providers: { ...value.providers, [provider]: { ...current, ...changes } },
    });
  }

  return (
    <>
      <SettingsGroup
        title="Provider"
        description="Every AI agent uses this provider. Each provider keeps its own key, so you can switch back without entering it again."
      >
        <DropDown
          value={provider}
          options={AI_PROVIDER_OPTIONS}
          placeholder="Select a provider"
          onChange={(next) => next && onChange({ ...value, provider: next as AIProvider })}
        />
      </SettingsGroup>

      <SettingsGroup title={label}>
        {/* Remount per provider so Replace mode doesn't carry over to the other key. */}
        <SecretField
          key={provider}
          label="API key"
          secret={current.apiKey}
          placeholder={keyPlaceholder}
          hint={`Create a key in your ${label} account. It's stored on the server and never shown again.`}
          onChange={(apiKey) => updateProvider({ apiKey })}
        />

        {models ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-gray-700">Model</span>
            <DropDown
              value={current.model}
              options={models}
              placeholder="Select a model"
              onChange={(model) => updateProvider({ model })}
            />
          </div>
        ) : (
          <FormField label="Model" hint={`The model ID from ${label}'s documentation.`}>
            {(id, hintId) => (
              <input
                id={id}
                type="text"
                spellCheck={false}
                aria-describedby={hintId}
                value={current.model}
                onChange={(event) => updateProvider({ model: event.target.value })}
                className={`${inputClassName} font-mono`}
              />
            )}
          </FormField>
        )}
      </SettingsGroup>

      <SettingsGroup
        title="AI agents"
        description="Each AI agent's channels, reply mode and instructions are set on the Agents page."
      >
        <Link
          to={PATHS.agents}
          className="text-sm font-medium text-blue-600 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          Manage AI agents
        </Link>
      </SettingsGroup>
    </>
  );
}

export default AISection;
