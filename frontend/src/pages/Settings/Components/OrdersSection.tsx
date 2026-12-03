import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import Button from "@/components/ui/Button";
import FormField, { inputClassName } from "@/components/ui/FormField";
import NumberInput from "@/components/ui/NumberInput";
import Toggle from "@/components/ui/Toggle";
import type { CityDeliveryFee } from "@/types/settings";
import type { SectionProps } from "../types";
import SettingsGroup from "./SettingsGroup";
import { MOCK_ORDERS } from "@/data/mocks";

// Placeholder data — replace with the cities from past shipping addresses (from the API).
const KNOWN_CITIES = [
  ...new Set(MOCK_ORDERS.map((order) => order.shippingAddress.city)),
].sort();

// City rows have no id of their own, so each gets a local one for its React key.
// Removing a row then doesn't shift typed text or focus into the next row.
let nextRowId = 0;
const newRowId = () => nextRowId++;

interface OrdersSectionProps extends SectionProps<"orders"> {
  currency: string;
}

function OrdersSection({ value, onChange, invalidField, currency }: OrdersSectionProps) {
  const citiesListId = useId();
  // Parallel to value.cityFees. The section remounts on save and reset, so they stay in step.
  const [rowIds, setRowIds] = useState(() => value.cityFees.map(newRowId));

  function update<K extends keyof typeof value>(key: K, next: (typeof value)[K]) {
    onChange({ ...value, [key]: next });
  }

  function updateCityFee(index: number, changes: Partial<CityDeliveryFee>) {
    update(
      "cityFees",
      value.cityFees.map((row, i) => (i === index ? { ...row, ...changes } : row)),
    );
  }

  function addCity() {
    update("cityFees", [...value.cityFees, { city: "", fee: value.defaultDeliveryFee }]);
    setRowIds((ids) => [...ids, newRowId()]);
  }

  function removeCity(index: number) {
    update(
      "cityFees",
      value.cityFees.filter((_, i) => i !== index),
    );
    setRowIds((ids) => ids.filter((_, i) => i !== index));
  }

  const invalid = (field: string) => invalidField === field || undefined;

  return (
    <>
      <SettingsGroup
        title="Delivery fee"
        description="Added to every new order. Orders already placed keep the fee they were placed with."
      >
        <div data-field="defaultDeliveryFee" className="contents">
          <FormField label={`Default fee (${currency})`}>
            {(id) => (
              <NumberInput
                id={id}
                step="any"
                value={value.defaultDeliveryFee}
                invalid={invalid("defaultDeliveryFee")}
                onChange={(fee) => update("defaultDeliveryFee", fee)}
                className="sm:max-w-40"
              />
            )}
          </FormField>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-gray-700">Fees for specific cities</span>
          {value.cityFees.length === 0 ? (
            <p className="text-sm text-gray-500">Every city uses the default fee.</p>
          ) : (
            <ul className="space-y-2">
              {value.cityFees.map((row, index) => (
                <li key={rowIds[index]} className="flex items-center gap-2">
                  <div data-field={`cityFees.${index}.city`} className="flex-1 min-w-0">
                    <input
                      type="text"
                      list={citiesListId}
                      value={row.city}
                      placeholder="City"
                      aria-label={`City ${index + 1}`}
                      aria-invalid={invalid(`cityFees.${index}.city`)}
                      // A new row starts empty, so put the cursor in it.
                      autoFocus={row.city === "" && index === value.cityFees.length - 1}
                      onChange={(event) => updateCityFee(index, { city: event.target.value })}
                      className={inputClassName}
                    />
                  </div>
                  <div data-field={`cityFees.${index}.fee`} className="w-24 shrink-0 sm:w-32">
                    <NumberInput
                      step="any"
                      value={row.fee}
                      invalid={invalid(`cityFees.${index}.fee`)}
                      ariaLabel={`Fee for ${row.city || `city ${index + 1}`} (${currency})`}
                      onChange={(fee) => updateCityFee(index, { fee })}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCity(index)}
                    aria-label={`Remove ${row.city || `city ${index + 1}`}`}
                    className="p-2 text-gray-500 rounded-lg shrink-0 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <datalist id={citiesListId}>
            {KNOWN_CITIES.map((city) => (
              <option key={city} value={city} />
            ))}
          </datalist>
          <div>
            <Button color="clear" onClick={addCity}>
              <Plus size={16} aria-hidden="true" />
              Add city
            </Button>
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="Free delivery"
        description="Orders whose items add up to this amount or more ship free, in every city."
        action={
          <Toggle
            checked={value.freeDeliveryEnabled}
            label="Free delivery on large orders"
            onChange={(enabled) => update("freeDeliveryEnabled", enabled)}
          />
        }
      >
        {value.freeDeliveryEnabled && (
          <div data-field="freeDeliveryThreshold" className="contents">
            <FormField
              label={`Order subtotal from (${currency})`}
              hint="The subtotal is the items only, before the delivery fee."
            >
              {(id, hintId) => (
                <NumberInput
                  id={id}
                  step="any"
                  min={0.01}
                  value={value.freeDeliveryThreshold}
                  invalid={invalid("freeDeliveryThreshold")}
                  ariaDescribedBy={hintId}
                  onChange={(amount) => update("freeDeliveryThreshold", amount)}
                  className="sm:max-w-40"
                />
              )}
            </FormField>
          </div>
        )}
      </SettingsGroup>

      <SettingsGroup
        title="Expected delivery"
        description="Fills in a new order's expected delivery date, and is what AI agents tell customers."
      >
        <div data-field="expectedDeliveryDays" className="contents">
          <FormField label="Days after the order is placed">
            {(id) => (
              <NumberInput
                id={id}
                value={value.expectedDeliveryDays}
                invalid={invalid("expectedDeliveryDays")}
                onChange={(days) => update("expectedDeliveryDays", days)}
                className="sm:max-w-40"
              />
            )}
          </FormField>
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="Payment"
        description="Cash on delivery is the only payment method for now. Orders ship unpaid and are marked paid when the cash is collected."
      />
    </>
  );
}

export default OrdersSection;
