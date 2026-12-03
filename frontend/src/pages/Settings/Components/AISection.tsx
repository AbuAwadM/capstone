import { Link } from "react-router";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import { PATHS } from "@/routes/paths";
import type { AIProviderSettings } from "@/types/settings";
import { AI_PROVIDER_OPTIONS, AI_PROVIDERS } from "../constants";
import type { SectionProps } from "../types";
import SecretField from "./SecretField";
import SettingsGroup from "./SettingsGroup";

function AISection({ value, onChange, invalidField }: SectionProps<"ai">) {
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
        <FormField label="AI provider">
          {(id) => (
            <DropDown
              id={id}
              value={provider}
              options={AI_PROVIDER_OPTIONS}
              placeholder="Select a provider"
              onChange={(next) => next && onChange({ ...value, provider: next })}
            />
          )}
        </FormField>
      </SettingsGroup>

      <SettingsGroup title={label}>
        <div data-field="apiKey" className="contents">
          {/* Remount per provider so Replace mode doesn't carry over to the other key. */}
          <SecretField
            key={provider}
            label="API key"
            secret={current.apiKey}
            placeholder={keyPlaceholder}
            hint={`Create a key in your ${label} account. It's stored on the server and never shown again.`}
            invalid={invalidField === "apiKey"}
            onChange={(apiKey) => updateProvider({ apiKey })}
          />
        </div>

        <div data-field="model" className="contents">
          {models ? (
            <FormField label="Model">
              {(id) => (
                <DropDown
                  id={id}
                  value={current.model}
                  options={models}
                  placeholder="Select a model"
                  onChange={(model) => updateProvider({ model })}
                />
              )}
            </FormField>
          ) : (
            <FormField label="Model" hint={`The model ID from ${label}'s documentation.`}>
              {(id, hintId) => (
                <input
                  id={id}
                  type="text"
                  spellCheck={false}
                  aria-describedby={hintId}
                  aria-invalid={invalidField === "model" || undefined}
                  value={current.model}
                  onChange={(event) => updateProvider({ model: event.target.value })}
                  className={`${inputClassName} font-mono`}
                />
              )}
            </FormField>
          )}
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="AI agents"
        description="Each AI agent's channels, reply mode and instructions are set on the Agents page."
      >
        <Link
          to={PATHS.agents}
          className="self-start text-sm font-medium text-blue-600 rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Manage AI agents
        </Link>
      </SettingsGroup>
    </>
  );
}

export default AISection;
