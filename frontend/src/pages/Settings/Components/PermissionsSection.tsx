import Toggle from "@/components/ui/Toggle";
import type { AgentPermission } from "@/types/settings";
import { PERMISSION_GROUPS } from "../constants";
import SettingsGroup from "./SettingsGroup";
import type { SectionProps } from "../types";

function PermissionsSection({ value, onChange }: SectionProps<"permissions">) {
  function setPermission(key: AgentPermission, allowed: boolean) {
    const next = { ...value, [key]: allowed };
    // Taking away "view" also takes away what depends on it.
    for (const group of PERMISSION_GROUPS) {
      for (const row of group.rows) {
        if (row.key && row.requires === key && !allowed) next[row.key] = false;
      }
    }
    onChange(next);
  }

  return (
    <SettingsGroup
      title="Role permissions"
      description="Applies to every human agent with the Agent role. Change someone's role on the Agents page."
    >
      <div className="overflow-hidden border border-gray-200 rounded-lg">
        <table className="w-full text-sm text-left">
          <thead className="text-gray-500 bg-gray-50">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-medium sm:px-4">
                Permission
              </th>
              <th scope="col" className="w-16 px-2 py-2.5 font-medium text-center sm:w-24 sm:px-4">
                Admin
              </th>
              <th scope="col" className="w-16 px-2 py-2.5 font-medium text-center sm:w-24 sm:px-4">
                Agent
              </th>
            </tr>
          </thead>
          {PERMISSION_GROUPS.map((group) => (
            <tbody key={group.label} className="border-t border-gray-200">
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={3}
                  className="px-3 pt-3 pb-1 text-xs sm:px-4 font-semibold tracking-wide text-gray-500 uppercase"
                >
                  {group.label}
                </th>
              </tr>
              {group.rows.map((row) => {
                const { key } = row;
                const fixed = key === undefined;
                const blocked = row.requires !== undefined && !value[row.requires];
                const checked = fixed ? Boolean(row.agent) : value[key];
                return (
                  <tr key={row.label}>
                    <td className="px-3 py-2 text-gray-700 sm:px-4">
                      {row.label}
                      {blocked && (
                        <span className="block text-xs text-gray-500">
                          Turn on "
                          {group.rows.find((r) => r.key === row.requires)?.label}" first.
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 sm:px-4">
                      <div className="flex justify-center">
                        <Toggle
                          checked
                          disabled
                          label={`Admins: ${row.label}`}
                          onChange={() => {}}
                        />
                      </div>
                    </td>
                    <td className="px-2 py-2 sm:px-4">
                      <div className="flex justify-center">
                        <Toggle
                          checked={checked}
                          disabled={fixed || blocked}
                          label={`Agents: ${row.label}`}
                          onChange={(allowed) => key && setPermission(key, allowed)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <p className="text-xs text-gray-500">
        Switches that can't be changed are fixed for that role: every agent can reply to
        customers, and only admins manage agents and settings.
      </p>
    </SettingsGroup>
  );
}

export default PermissionsSection;
