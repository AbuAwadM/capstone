import type { Settings, SettingsSection } from "@/types/settings";

/** Every section edits its own slice of the settings draft. */
export interface SectionProps<K extends SettingsSection> {
  value: Settings[K];
  onChange: (value: Settings[K]) => void;
}
