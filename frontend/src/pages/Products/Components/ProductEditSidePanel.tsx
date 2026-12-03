import type { Product } from "@/types/product";
import { useRef, useState } from "react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropDown from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import FormFooter from "@/components/ui/FormFooter";
import ImageUpload from "@/components/ui/ImageUpload";
import NumberInput from "@/components/ui/NumberInput";
import SidePanel from "@/components/ui/SidePanel";
import Toggle from "@/components/ui/Toggle";
import { CATEGORY_OPTIONS } from "../constants";

interface ProductFormValues {
  name: string;
  price: number; // NaN while the box is empty
  stock: number;
  sku: string;
  category: string;
  visibleToAi: boolean;
  aiDescription: string;
}

type FieldName = keyof ProductFormValues;

const EMPTY_FORM: ProductFormValues = {
  name: "",
  price: NaN,
  stock: NaN,
  sku: "",
  category: "",
  // The AI can tell customers about a product (even out of stock) unless it's hidden.
  visibleToAi: true,
  aiDescription: "",
};

function toFormValues(product: Product | null): ProductFormValues {
  if (!product) return EMPTY_FORM;
  return {
    name: product.name,
    price: product.price,
    stock: product.stock,
    sku: product.sku ?? "",
    category: product.category,
    visibleToAi: product.visibleToAi,
    aiDescription: product.aiDescription ?? "",
  };
}

// All the checks in one place; returns the first problem so that field can be focused.
function validate(
  form: ProductFormValues,
  otherProducts: Product[],
): { field: FieldName; message: string } | null {
  if (!form.name.trim()) return { field: "name", message: "Enter a product name." };
  if (!Number.isFinite(form.price) || form.price < 0) {
    return { field: "price", message: "Enter a price of 0 or more." };
  }
  if (!Number.isInteger(form.stock) || form.stock < 0) {
    return { field: "stock", message: "Enter the stock as a whole number of 0 or more." };
  }
  const sku = form.sku.trim().toLowerCase();
  if (sku && otherProducts.some((p) => p.sku?.trim().toLowerCase() === sku)) {
    return { field: "sku", message: "Another product already uses this SKU." };
  }
  if (!form.category) return { field: "category", message: "Pick a category." };
  return null;
}

interface ProductEditSidePanelProps {
  // null = creating a new product.
  product: Product | null;
  // Used to keep SKUs unique.
  products: Product[];
  onSave: (product: Product) => void;
  onDelete: (productId: string) => void;
}

function ProductEditSidePanel({ product, products, onSave, onDelete }: ProductEditSidePanelProps) {
  const initialForm = toFormValues(product);
  const [form, setForm] = useState<ProductFormValues>(initialForm);
  // undefined: image untouched. File: a new image was picked. null: the image was removed.
  const [image, setImage] = useState<File | null | undefined>(undefined);
  // Bumped on reset so ImageUpload remounts and drops its preview.
  const [resetCount, setResetCount] = useState(0);
  const [error, setError] = useState<{ field: FieldName; message: string } | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const isDirty =
    image !== undefined ||
    (Object.keys(form) as FieldName[]).some((field) => !Object.is(form[field], initialForm[field]));

  function updateField<K extends FieldName>(field: K, value: ProductFormValues[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validate(
      form,
      products.filter((p) => p.id !== product?.id),
    );
    if (problem) {
      setError(problem);
      // Each field sits in a [data-field] wrapper, since FormField owns the input ids.
      formRef.current
        ?.querySelector<HTMLElement>(`[data-field="${problem.field}"] :is(input, select, textarea)`)
        ?.focus();
      return;
    }

    // TODO: upload the new image to the FastAPI endpoint; it returns the real imageUrl.
    // Until then a temporary browser URL shows the picked file.
    const imageUrl =
      image === undefined ? (product?.imageUrl ?? null) : image && URL.createObjectURL(image);
    const sku = form.sku.trim();

    // TODO: POST / PATCH through the FastAPI endpoint.
    onSave({
      ...product,
      id: product?.id ?? "", // a new product's id is set when it's saved
      name: form.name.trim(),
      price: form.price,
      stock: form.stock,
      sku: sku || null,
      category: form.category,
      visibleToAi: form.visibleToAi,
      imageUrl,
      aiDescription: form.aiDescription.trim(),
    });
  }

  function handleReset() {
    setForm(initialForm);
    setImage(undefined);
    setError(null);
    setResetCount((count) => count + 1);
  }

  const invalid = (field: FieldName) => error?.field === field || undefined;

  return (
    <SidePanel
      header={
        <h2 className="text-lg font-semibold text-gray-900">
          {product ? "Edit Product" : "New Product"}
        </h2>
      }
    >
      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
        {/* @container: the field rows go side by side only when the panel is wide enough. */}
        <div className="@container flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
          <ImageUpload
            key={resetCount}
            src={product?.imageUrl}
            label="Product image"
            onChange={setImage}
          />

          <div data-field="name">
            <FormField label="Product name">
              {(id) => (
                <input
                  id={id}
                  type="text"
                  value={form.name}
                  aria-invalid={invalid("name")}
                  placeholder="e.g. Wireless Earbuds"
                  onChange={(event) => updateField("name", event.target.value)}
                  className={inputClassName}
                />
              )}
            </FormField>
          </div>

          <div className="grid gap-3 @sm:grid-cols-2">
            <div data-field="price">
              <FormField label="Price">
                {(id) => (
                  <NumberInput
                    id={id}
                    value={form.price}
                    invalid={invalid("price")}
                    step={0.01}
                    placeholder="0.00"
                    onChange={(price) => updateField("price", price)}
                  />
                )}
              </FormField>
            </div>

            <div data-field="stock">
              <FormField label="Stock">
                {(id) => (
                  <NumberInput
                    id={id}
                    value={form.stock}
                    invalid={invalid("stock")}
                    placeholder="0"
                    onChange={(stock) => updateField("stock", stock)}
                  />
                )}
              </FormField>
            </div>
          </div>

          <div className="grid gap-3 @sm:grid-cols-2">
            <div data-field="sku">
              <FormField label="SKU (optional)">
                {(id) => (
                  <input
                    id={id}
                    type="text"
                    value={form.sku}
                    aria-invalid={invalid("sku")}
                    placeholder="e.g. WE-001"
                    onChange={(event) => updateField("sku", event.target.value)}
                    className={inputClassName}
                  />
                )}
              </FormField>
            </div>

            <div data-field="category">
              <FormField label="Category">
                {(id) => (
                  <DropDown
                    id={id}
                    value={form.category}
                    options={CATEGORY_OPTIONS}
                    placeholder="Select a category"
                    onChange={(category) => updateField("category", category)}
                  />
                )}
              </FormField>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-gray-50">
            <div>
              <p className="text-sm font-medium text-gray-700">Visible to AI</p>
              <p className="text-xs text-gray-500">
                The AI can tell customers about it, even when it's out of stock.
              </p>
            </div>
            <Toggle
              checked={form.visibleToAi}
              label="Visible to AI"
              onChange={(visible) => updateField("visibleToAi", visible)}
            />
          </div>

          {/* The AI description box grows to fill the leftover height. */}
          <FormField
            label="Description for AI"
            className="flex-1"
            hint="What the AI assistant should know when answering customers — features, sizing, care, FAQs."
          >
            {(id, hintId) => (
              <textarea
                id={id}
                rows={3}
                aria-describedby={hintId}
                value={form.aiDescription}
                onChange={(event) => updateField("aiDescription", event.target.value)}
                className={`${inputClassName} flex-1 min-h-20 resize-none`}
              />
            )}
          </FormField>
        </div>

        <FormFooter
          submitLabel={product ? "Save changes" : "Add product"}
          onReset={handleReset}
          disabled={!isDirty}
          error={error?.message}
          danger={
            product && (
              <Button color="danger" onClick={() => setIsDeleteDialogOpen(true)}>
                Delete
              </Button>
            )
          }
        />
      </form>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        title={`Delete ${product?.name}?`}
        message="This will permanently remove the product. This can't be undone."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => {
          setIsDeleteDialogOpen(false);
          if (product) onDelete(product.id);
        }}
        onCancel={() => setIsDeleteDialogOpen(false)}
      />
    </SidePanel>
  );
}

export default ProductEditSidePanel;
