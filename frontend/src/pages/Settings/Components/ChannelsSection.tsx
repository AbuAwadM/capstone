import type { Platform } from "@/api/conversations";
import Badge from "@/components/ui/Badge";
import FormField, { inputClassName } from "@/components/ui/FormField";
import Toggle from "@/components/ui/Toggle";
import { PLATFORMS } from "@/constants/platforms";
import type { ChannelSettings } from "@/types/settings";
import { CHANNEL_SETUP } from "../constants";
import { getChannelStatus, webhookUrl, type ChannelStatus } from "../utils";
import CopyField from "@/components/ui/CopyField";
import SecretField from "./SecretField";
import SettingsGroup from "./SettingsGroup";
import type { SectionProps } from "./types";

const STATUS_BADGES: Record<ChannelStatus, { label: string; className?: string }> = {
  connected: { label: "Connected", className: "bg-green-100 text-green-800" },
  incomplete: { label: "Needs setup", className: "bg-amber-100 text-amber-800" },
  off: { label: "Off" },
};

function ChannelsSection({ value, onChange }: SectionProps<"channels">) {
  function updateChannel(platform: Platform, next: ChannelSettings) {
    onChange({ ...value, [platform]: next });
  }

  return (
    <>
      {(Object.keys(PLATFORMS) as Platform[]).map((platform) => {
        const channel = value[platform];
        const setup = CHANNEL_SETUP[platform];
        const status = STATUS_BADGES[getChannelStatus(platform, channel)];
        const label = PLATFORMS[platform].label;

        return (
          <SettingsGroup
            key={platform}
            title={label}
            description={setup.description}
            action={
              <div className="flex items-center gap-3">
                <Badge className={status.className}>{status.label}</Badge>
                <Toggle
                  checked={channel.enabled}
                  label={`Receive ${label} messages`}
                  onChange={(enabled) => updateChannel(platform, { ...channel, enabled })}
                />
              </div>
            }
          >
            {channel.enabled ? (
              <>
                {setup.fields.map((field) => (
                  <FormField key={field.key} label={field.label}>
                    {(id) => (
                      <input
                        id={id}
                        type="text"
                        spellCheck={false}
                        value={channel.fields[field.key] ?? ""}
                        onChange={(event) =>
                          updateChannel(platform, {
                            ...channel,
                            fields: { ...channel.fields, [field.key]: event.target.value },
                          })
                        }
                        className={`${inputClassName} font-mono`}
                      />
                    )}
                  </FormField>
                ))}

                {setup.secrets.map((field) => (
                  <SecretField
                    key={field.key}
                    label={field.label}
                    secret={channel.secrets[field.key] ?? { isSet: false, value: "" }}
                    onChange={(secret) =>
                      updateChannel(platform, {
                        ...channel,
                        secrets: { ...channel.secrets, [field.key]: secret },
                      })
                    }
                  />
                ))}

                {setup.webhook === "meta" ? (
                  <div className="flex flex-col gap-3 p-3 rounded-lg bg-gray-50">
                    <p className="text-xs text-gray-500">
                      In your Meta app's webhook settings, paste this callback URL and verify
                      token so {label} messages reach the inbox.
                    </p>
                    <CopyField label="Callback URL" value={webhookUrl(platform)} />
                    {channel.verifyToken ? (
                      <CopyField label="Verify token" value={channel.verifyToken} />
                    ) : (
                      <p className="text-xs text-gray-500">
                        The verify token appears here after you save.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">
                    Omnishop registers its webhook with {label} when you save the bot token.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-500">
                Off: new {label} messages don't reach the inbox and agents can't reply there.
                Saved credentials are kept.
              </p>
            )}
          </SettingsGroup>
        );
      })}
    </>
  );
}

export default ChannelsSection;
