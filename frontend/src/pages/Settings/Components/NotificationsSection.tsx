import { useState } from "react";
import Button from "@/components/ui/Button";
import DropDown from "@/components/ui/DropDown";
import Toggle from "@/components/ui/Toggle";
import type { NotificationRecipients } from "@/types/settings";
import { NOTIFICATION_EVENTS, RECIPIENT_OPTIONS } from "../constants";
import SettingsGroup from "./SettingsGroup";
import type { SectionProps } from "./types";

// Browser permission is per device, so it's shown here but not saved with the settings.
function getBrowserPermission(): NotificationPermission | "unsupported" {
  return "Notification" in window ? Notification.permission : "unsupported";
}

function NotificationsSection({ value, onChange }: SectionProps<"notifications">) {
  const [permission, setPermission] = useState(getBrowserPermission);

  async function requestPermission() {
    setPermission(await Notification.requestPermission());
  }

  return (
    <>
      <SettingsGroup
        title="Events"
        description="Alerts show in the app. Choose whether every agent gets each one or only admins."
      >
        <ul className="divide-y divide-gray-200 border border-gray-200 rounded-lg">
          {NOTIFICATION_EVENTS.map((event) => {
            const setting = value[event.key];
            return (
              <li key={event.key} className="flex items-center gap-3 px-3 py-2.5">
                <Toggle
                  checked={setting.enabled}
                  label={event.label}
                  onChange={(enabled) =>
                    onChange({ ...value, [event.key]: { ...setting, enabled } })
                  }
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{event.label}</p>
                  <p className="text-xs text-gray-500">{event.description}</p>
                </div>
                <DropDown
                  className="w-36 shrink-0"
                  value={setting.recipients}
                  options={RECIPIENT_OPTIONS}
                  placeholder={`Who gets "${event.label}"`}
                  onChange={(recipients) =>
                    recipients &&
                    onChange({
                      ...value,
                      [event.key]: { ...setting, recipients: recipients as NotificationRecipients },
                    })
                  }
                />
              </li>
            );
          })}
        </ul>
      </SettingsGroup>

      <SettingsGroup
        title="Browser notifications on this device"
        description="Also show these alerts as system notifications while Omnishop is open in this browser. Each agent allows this on their own device."
      >
        {permission === "granted" && (
          <p className="text-sm text-green-700">Allowed in this browser.</p>
        )}
        {permission === "default" && (
          <div>
            <Button type="button" color="clear" size="medium" onClick={requestPermission}>
              Allow browser notifications
            </Button>
          </div>
        )}
        {permission === "denied" && (
          <p className="text-sm text-gray-600">
            Blocked in this browser. Allow notifications for this site in the browser's site
            settings.
          </p>
        )}
        {permission === "unsupported" && (
          <p className="text-sm text-gray-600">This browser doesn't support notifications.</p>
        )}
      </SettingsGroup>
    </>
  );
}

export default NotificationsSection;
