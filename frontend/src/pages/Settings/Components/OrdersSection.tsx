import { useEffect, useId, useState } from "react";
import { Plus, X } from "lucide-react";
import Button from "@/components/ui/Button";
import FormField, { inputClassName } from "@/components/ui/FormField";
import Toggle from "@/components/ui/Toggle";
import { fetchOrders } from "@/api/orders";
import type { CityDeliveryFee } from "@/types/settings";
import NumberInput from "./NumberInput";
import SettingsGroup from "./SettingsGroup";
import type { SectionProps } from "./types";

/** The cities from past shipping addresses, suggested when adding a city fee. */
function useKnownCities(): string[] {
  const [cities, setCities] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetchOrders({ signal: controller.signal })
      .then((orders) =>
        setCities([...new Set(orders.map((o) => o.shippingAddress.city))].sort()),
      )
      // Only suggestions: the field still works without them.
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return cities;
}

interface OrdersSectionProps extends SectionProps<"orders"> {
  currency: string;
}

function OrdersSection({ value, onChange, currency }: OrdersSectionProps) {
  const citiesListId = useId();
  const knownCities = useKnownCities();

  function update<K extends keyof typeof value>(key: K, next: (typeof value)[K]) {
    onChange({ ...value, [key]: next });
  }

  function updateCityFee(index: number, changes: Partial<CityDeliveryFee>) {
    update(
      "cityFees",
      value.cityFees.map((row, i) => (i === index ? { ...row, ...changes } : row)),
    );
  }

  return (
    <>
      <SettingsGroup
        title="Delivery fee"
        description="Added to every new order. Orders already placed keep the fee they were placed with."
      >
        <FormField label={`Default fee (${currency})`}>
          {(id) => (
            <NumberInput
              id={id}
              step="any"
              value={value.defaultDeliveryFee}
              onChange={(fee) => update("defaultDeliveryFee", fee)}
              className="max-w-40"
            />
          )}
        </FormField>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-gray-700">Fees for specific cities</span>
          {value.cityFees.length === 0 ? (
            <p className="text-sm text-gray-500">Every city uses the default fee.</p>
          ) : (
            <ul className="space-y-2">
              {value.cityFees.map((row, index) => (
                <li key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    list={citiesListId}
                    value={row.city}
                    placeholder="City"
                    aria-label={`City ${index + 1}`}
                    onChange={(event) => updateCityFee(index, { city: event.target.value })}
                    className={`${inputClassName} flex-1`}
                  />
                  <NumberInput
                    step="any"
                    value={row.fee}
                    ariaLabel={`Fee for ${row.city || `city ${index + 1}`} (${currency})`}
                    onChange={(fee) => updateCityFee(index, { fee })}
                    className="max-w-32"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      update("cityFees", value.cityFees.filter((_, i) => i !== index))
                    }
                    aria-label={`Remove ${row.city || `city ${index + 1}`}`}
                    className="p-2 text-gray-500 rounded-lg hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <datalist id={citiesListId}>
            {knownCities.map((city) => (
              <option key={city} value={city} />
            ))}
          </datalist>
          <div>
            <Button
              type="button"
              color="clear"
              onClick={() =>
                update("cityFees", [
                  ...value.cityFees,
                  { city: "", fee: value.defaultDeliveryFee },
                ])
              }
            >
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
                ariaDescribedBy={hintId}
                onChange={(amount) => update("freeDeliveryThreshold", amount)}
                className="max-w-40"
              />
            )}
          </FormField>
        )}
      </SettingsGroup>

      <SettingsGroup
        title="Expected delivery"
        description="Fills in a new order's expected delivery date, and is what AI agents tell customers."
      >
        <FormField label="Days after the order is placed">
          {(id) => (
            <NumberInput
              id={id}
              value={value.expectedDeliveryDays}
              onChange={(days) => update("expectedDeliveryDays", days)}
              className="max-w-40"
            />
          )}
        </FormField>
      </SettingsGroup>

      <SettingsGroup
        title="Payment"
        description="Cash on delivery is the only payment method for now. Orders ship unpaid and are marked paid when the cash is collected."
      />
    </>
  );
}

export default OrdersSection;
