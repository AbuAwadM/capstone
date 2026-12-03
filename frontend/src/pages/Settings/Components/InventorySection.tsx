import { useState } from "react";
import { Plus, X } from "lucide-react";
import Button from "@/components/ui/Button";
import FormField, { inputClassName } from "@/components/ui/FormField";
import dummyProducts from "@/data/dummyProducts.json";
import type { Product } from "@/types/product";
import NumberInput from "./NumberInput";
import SettingsGroup from "./SettingsGroup";
import type { SectionProps } from "./types";

// Placeholder data — replace with product counts per category from the API.
const PRODUCTS = dummyProducts as Product[];

function countProducts(category: string): number {
  return PRODUCTS.filter((product) => product.category === category).length;
}

/** "Home & Garden" → "home-garden", made unique against the existing values. */
function toCategoryValue(label: string, taken: string[]): string {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "category";
  let value = base;
  for (let n = 2; taken.includes(value); n++) value = `${base}-${n}`;
  return value;
}

function InventorySection({ value, onChange }: SectionProps<"inventory">) {
  const [newCategory, setNewCategory] = useState("");

  function addCategory() {
    const label = newCategory.trim();
    if (!label) return;
    const slug = toCategoryValue(label, value.categories.map((c) => c.value));
    onChange({ ...value, categories: [...value.categories, { value: slug, label }] });
    setNewCategory("");
  }

  return (
    <>
      <SettingsGroup
        title="Low stock"
        description="Products at or below this many units show as Low Stock on the Products page."
      >
        <FormField label="Low-stock threshold (units)">
          {(id) => (
            <NumberInput
              id={id}
              value={value.lowStockThreshold}
              onChange={(threshold) => onChange({ ...value, lowStockThreshold: threshold })}
              className="max-w-40"
            />
          )}
        </FormField>
      </SettingsGroup>

      <SettingsGroup
        title="Product categories"
        description="Used to group products and filter the Products page. A category with products in it can be renamed but not removed."
      >
        <ul className="space-y-2">
          {value.categories.map((category, index) => {
            const count = countProducts(category.value);
            return (
              <li key={category.value} className="flex items-center gap-2">
                <input
                  type="text"
                  value={category.label}
                  aria-label={`Category ${index + 1} name`}
                  onChange={(event) =>
                    onChange({
                      ...value,
                      categories: value.categories.map((c, i) =>
                        i === index ? { ...c, label: event.target.value } : c,
                      ),
                    })
                  }
                  className={`${inputClassName} flex-1`}
                />
                <span className="w-24 text-xs text-right text-gray-500 shrink-0">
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
                  className="p-2 text-gray-500 rounded-lg hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-30 disabled:pointer-events-none"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newCategory}
            placeholder="New category"
            aria-label="New category name"
            onChange={(event) => setNewCategory(event.target.value)}
            // Enter adds the category instead of submitting the whole settings form.
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCategory();
              }
            }}
            className={`${inputClassName} flex-1`}
          />
          <Button type="button" color="clear" size="medium" onClick={addCategory}>
            <Plus size={16} aria-hidden="true" />
            Add
          </Button>
        </div>
      </SettingsGroup>
    </>
  );
}

export default InventorySection;
