import type { Settings, SettingsSection } from "@/types/settings";

/** Every section edits its own slice of the settings draft. */
export interface SectionProps<K extends SettingsSection> {
  value: Settings[K];
  onChange: (value: Settings[K]) => void;
  /** The field the last failed save complained about, marked aria-invalid (see SettingsProblem). */
  invalidField?: string | null;
}

/** Why a section can't be saved, and which field to mark and focus. */
export interface SettingsProblem {
  message: string;
  /** Matches a `data-field` wrapper in the section, e.g. "storeName" or "cityFees.2.fee". */
  field?: string;
}
