import { useState } from "react";
import { Plus, X } from "lucide-react";
import Button from "@/components/ui/Button";
import FormField, { inputClassName } from "@/components/ui/FormField";
import NumberInput from "@/components/ui/NumberInput";
import type { SectionProps } from "../types";
import { toCategoryValue } from "../utils";
import SettingsGroup from "./SettingsGroup";
import { MOCK_PRODUCTS } from "@/data/mocks";

// Placeholder data — replace with product counts per category from the API.
const PRODUCTS = MOCK_PRODUCTS;

function countProducts(category: string): number {
  return PRODUCTS.filter((product) => product.category === category).length;
}

function InventorySection({ value, onChange, invalidField }: SectionProps<"inventory">) {
  // The row just added, so its name box gets the cursor.
  const [addedValue, setAddedValue] = useState<string | null>(null);

  // Adds an empty row straight into the draft, so a name typed there is part of the
  // changes like any other edit (an empty name is caught on save). Its stored value is
  // a placeholder until the save turns the name into one (see prepareForSave).
  function addCategory() {
    const placeholder = toCategoryValue(
      "new-category",
      value.categories.map((c) => c.value),
    );
    onChange({ ...value, categories: [...value.categories, { value: placeholder, label: "" }] });
    setAddedValue(placeholder);
  }

  return (
    <>
      <SettingsGroup
        title="Low stock"
        description="Products at or below this many units show as Low Stock on the Products page."
      >
        <div data-field="lowStockThreshold" className="contents">
          <FormField label="Low-stock threshold (units)">
            {(id) => (
              <NumberInput
                id={id}
                value={value.lowStockThreshold}
                invalid={invalidField === "lowStockThreshold"}
                onChange={(threshold) => onChange({ ...value, lowStockThreshold: threshold })}
                className="sm:max-w-40"
              />
            )}
          </FormField>
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="Product categories"
        description="Used to group products and filter the Products page. A category with products in it can be renamed but not removed."
      >
        {value.categories.length > 0 && (
          <ul className="space-y-2">
            {value.categories.map((category, index) => {
              const count = countProducts(category.value);
              const field = `categories.${index}`;
              return (
                <li key={category.value} data-field={field} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={category.label}
                    placeholder="Category name"
                    aria-label={`Category ${index + 1} name`}
                    aria-invalid={invalidField === field || undefined}
                    autoFocus={category.value === addedValue}
                    onChange={(event) =>
                      onChange({
                        ...value,
                        categories: value.categories.map((c, i) =>
                          i === index ? { ...c, label: event.target.value } : c,
                        ),
                      })
                    }
                    className={`${inputClassName} flex-1 min-w-0`}
                  />
                  <span className="text-xs text-right text-gray-500 w-20 sm:w-24 shrink-0">
                    {count === 1 ? "1 product" : `${count} products`}
                  </span>
                  <button
                    type="button"
                    disabled={count > 0}
                    title={count > 0 ? "Move its products to another category first" : undefined}
                    onClick={() =>
                      onChange({
                        ...value,
                        categories: value.categories.filter((_, i) => i !== index),
                      })
                    }
                    aria-label={`Remove ${category.label || `category ${index + 1}`}`}
                    className="p-2 text-gray-500 rounded-lg shrink-0 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div>
          <Button color="clear" onClick={addCategory}>
            <Plus size={16} aria-hidden="true" />
            Add category
          </Button>
        </div>
      </SettingsGroup>
    </>
  );
}

export default InventorySection;
