import { useState } from "react";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import {
  DATE_FORMAT_OPTIONS,
  getCurrencyOptions,
  getTimeZoneOptions,
  TIME_FORMAT_OPTIONS,
} from "../constants";
import type { SectionProps } from "../types";
import { previewDateTime, previewPrice } from "../utils";
import SettingsGroup from "./SettingsGroup";

function GeneralSection({ value, onChange, invalidField }: SectionProps<"general">) {
  // Fixed when the page opens, so the preview doesn't tick while you edit.
  const [now] = useState(() => new Date());

  function update<K extends keyof typeof value>(key: K, next: (typeof value)[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <>
      <SettingsGroup title="Store">
        <div data-field="storeName" className="contents">
          <FormField label="Store name" hint="The name of your shop.">
            {(id, hintId) => (
              <input
                id={id}
                type="text"
                aria-describedby={hintId}
                aria-invalid={invalidField === "storeName" || undefined}
                value={value.storeName}
                onChange={(event) => update("storeName", event.target.value)}
                className={inputClassName}
              />
            )}
          </FormField>
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="Currency"
        description="Used for every price, order total and delivery fee."
      >
        <FormField
          label="Store currency"
          hint="Existing prices aren't converted. Change product prices yourself if the currency changes."
        >
          {(id, hintId) => (
            <DropDown
              id={id}
              aria-describedby={hintId}
              value={value.currency}
              options={getCurrencyOptions()}
              placeholder="Select a currency"
              onChange={(currency) => currency && update("currency", currency)}
            />
          )}
        </FormField>
      </SettingsGroup>

      <SettingsGroup
        title="Date and time"
        description="Times are saved in UTC and shown in the store's time zone."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Date format">
            {(id) => (
              <DropDown
                id={id}
                value={value.dateFormat}
                options={DATE_FORMAT_OPTIONS}
                placeholder="Select a date format"
                onChange={(format) => format && update("dateFormat", format)}
              />
            )}
          </FormField>
          <FormField label="Time format">
            {(id) => (
              <DropDown
                id={id}
                value={value.timeFormat}
                options={TIME_FORMAT_OPTIONS}
                placeholder="Select a time format"
                onChange={(format) => format && update("timeFormat", format)}
              />
            )}
          </FormField>
        </div>
        <FormField
          label="Time zone"
          hint={`Decides when "today" starts, so order dates and Overdue are the same for every agent.`}
        >
          {(id, hintId) => (
            <DropDown
              id={id}
              aria-describedby={hintId}
              value={value.timeZone}
              options={getTimeZoneOptions()}
              placeholder="Select a time zone"
              onChange={(zone) => zone && update("timeZone", zone)}
            />
          )}
        </FormField>
      </SettingsGroup>

      <SettingsGroup title="Preview">
        <dl className="space-y-1.5 text-sm">
          <div className="flex flex-wrap justify-between gap-x-2">
            <dt className="text-gray-600">Price</dt>
            <dd className="text-gray-900 tabular-nums">{previewPrice(149.97, value.currency)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-2">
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
