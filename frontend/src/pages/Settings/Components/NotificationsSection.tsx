import DropDown from "@/components/ui/DropDown";
import Toggle from "@/components/ui/Toggle";
import { NOTIFICATION_EVENTS, RECIPIENT_OPTIONS } from "../constants";
import type { SectionProps } from "../types";
import SettingsGroup from "./SettingsGroup";

// Alerts are in-app only; there are no browser, email or push notifications.
function NotificationsSection({ value, onChange }: SectionProps<"notifications">) {
  return (
    <SettingsGroup
      title="Events"
      description="Alerts show in the app. Choose whether every agent gets each one or only admins."
    >
      <ul className="border border-gray-200 divide-y divide-gray-200 rounded-lg">
        {NOTIFICATION_EVENTS.map((event) => {
          const setting = value[event.key];
          return (
            <li key={event.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <Toggle
                checked={setting.enabled}
                label={event.label}
                onChange={(enabled) => onChange({ ...value, [event.key]: { ...setting, enabled } })}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900">{event.label}</p>
                <p className="text-xs text-gray-500">{event.description}</p>
              </div>
              {/* Full width under the text on phones; a fixed column beside it from sm up. */}
              <DropDown
                className="w-full sm:w-36 sm:shrink-0"
                value={setting.recipients}
                options={RECIPIENT_OPTIONS}
                placeholder={`Who gets "${event.label}"`}
                // Who gets an alert that's off doesn't matter, so it can't be changed.
                disabled={!setting.enabled}
                onChange={(recipients) =>
                  recipients && onChange({ ...value, [event.key]: { ...setting, recipients } })
                }
              />
            </li>
          );
        })}
      </ul>
    </SettingsGroup>
  );
}

export default NotificationsSection;
