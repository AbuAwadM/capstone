import { useState } from "react";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import type { DateFormat, TimeFormat } from "@/types/settings";
import {
  CURRENCY_OPTIONS,
  DATE_FORMAT_OPTIONS,
  TIME_FORMAT_OPTIONS,
  TIME_ZONE_OPTIONS,
} from "../constants";
import { previewDateTime, previewPrice } from "../utils";
import SettingsGroup from "./SettingsGroup";
import type { SectionProps } from "./types";

function GeneralSection({ value, onChange }: SectionProps<"general">) {
  // Fixed when the page opens, so the preview doesn't tick while you edit.
  const [now] = useState(() => new Date());

  function update<K extends keyof typeof value>(key: K, next: (typeof value)[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <>
      <SettingsGroup title="Store">
        <FormField label="Store name" hint="Shown in the sidebar and on the login page.">
          {(id, hintId) => (
            <input
              id={id}
              type="text"
              required
              aria-describedby={hintId}
              value={value.storeName}
              onChange={(event) => update("storeName", event.target.value)}
              className={inputClassName}
            />
          )}
        </FormField>
      </SettingsGroup>

      <SettingsGroup
        title="Currency"
        description="Used for every price, order total and delivery fee."
      >
        <DropDown
          value={value.currency}
          options={CURRENCY_OPTIONS}
          placeholder="Select a currency"
          onChange={(currency) => currency && update("currency", currency)}
        />
        <p className="text-xs text-gray-500">
          Existing prices aren't converted. Change product prices yourself if the currency changes.
        </p>
      </SettingsGroup>

      <SettingsGroup
        title="Date and time"
        description="Times are saved in UTC and shown in the store's time zone."
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-gray-700">Date format</span>
            <DropDown
              value={value.dateFormat}
              options={DATE_FORMAT_OPTIONS}
              placeholder="Select a date format"
              onChange={(format) => format && update("dateFormat", format as DateFormat)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-gray-700">Time format</span>
            <DropDown
              value={value.timeFormat}
              options={TIME_FORMAT_OPTIONS}
              placeholder="Select a time format"
              onChange={(format) => format && update("timeFormat", format as TimeFormat)}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-gray-700">Time zone</span>
          <DropDown
            value={value.timeZone}
            options={TIME_ZONE_OPTIONS}
            placeholder="Select a time zone"
            onChange={(zone) => zone && update("timeZone", zone)}
          />
          <p className="text-xs text-gray-500">
            Decides when "today" starts, so order dates and Overdue are the same for every agent.
          </p>
        </div>
      </SettingsGroup>

      <SettingsGroup title="Preview">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-gray-600">Price</dt>
            <dd className="text-gray-900 tabular-nums">{previewPrice(149.97, value.currency)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-gray-600">Date and time</dt>
            <dd className="text-gray-900 tabular-nums">
              {previewDateTime(now, value.dateFormat, value.timeFormat, value.timeZone)}
            </dd>
          </div>
        </dl>
      </SettingsGroup>
    </>
  );
}

export default GeneralSection;
