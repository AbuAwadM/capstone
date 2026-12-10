import { useState } from "react";
import {
  createProduct,
  deleteProduct,
  deleteProductImage,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  updateProduct,
  uploadProductImage,
  type ProductOut,
} from "@/api/products";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import DropDown, { type DropDownOption } from "@/components/ui/DropDown";
import FormField, { inputClassName } from "@/components/ui/FormField";
import ImageUpload from "@/components/ui/ImageUpload";
import type { Product } from "@/types/product";

interface ProductFormValues {
  image: File | null; // a newly picked image, uploaded on save
  imageRemoved: boolean; // the remove button was clicked: clear the image on save
  name: string;
  price: string; // kept as text while typing; convert to a whole number on save
  stock: string; // same — convert to a whole number on save
  sku: string;
  category: string;
  aiDescription: string;
}

const EMPTY_FORM: ProductFormValues = {
  image: null,
  imageRemoved: false,
  name: "",
  price: "",
  stock: "",
  sku: "",
  category: "",
  aiDescription: "",
};

function toFormValues(product: Product | null): ProductFormValues {
  if (!product) return EMPTY_FORM;
  return {
    ...EMPTY_FORM,
    name: product.name,
    price: String(product.price),
    stock: String(product.stock),
    sku: product.sku ?? "",
    category: product.category,
    aiDescription: product.description ?? "",
  };
}

interface ProductEditSidePanelProps {
  // null = creating a new product.
  product: Product | null;
  // The categories the category dropdown offers.
  categoryOptions: DropDownOption[];
  // Called with the product the backend created, so the page can add it to the table.
  onCreated: (product: ProductOut) => void;
  // Called with the product as the backend saved it, so the page can update its row.
  onUpdated: (product: ProductOut) => void;
  // Called once the backend has deleted the product, so the page can drop its row.
  onDeleted: (id: string) => void;
}

function ProductEditSidePanel({
  product,
  categoryOptions,
  onCreated,
  onUpdated,
  onDeleted,
}: ProductEditSidePanelProps) {
  const initialForm = toFormValues(product);
  const [form, setForm] = useState<ProductFormValues>(initialForm);
  // Bumped on reset so ImageUpload remounts and drops its preview.
  const [resetCount, setResetCount] = useState(0);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function updateField<K extends keyof ProductFormValues>(
    field: K,
    value: ProductFormValues[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.category) {
      setSaveError("Choose a category.");
      return;
    }
    // Checked here too, so a bad image doesn't fail after the product is already saved.
    if (form.image && !IMAGE_TYPES.includes(form.image.type)) {
      setSaveError("The image must be a JPEG, PNG, WebP or GIF.");
      return;
    }
    if (form.image && form.image.size > MAX_IMAGE_BYTES) {
      setSaveError("The image must be 2 MB or smaller.");
      return;
    }
    // The form's fields in the backend's shape. Empty SKU / description clear them.
    const fields = {
      sku: form.sku.trim() || null,
      name: form.name.trim(),
      description: form.aiDescription.trim() || null,
      price: Number(form.price),
      category_id: Number(form.category),
      stock_quantity: Number(form.stock),
    };
    setIsSaving(true);
    setSaveError(null);
    try {
      if (product) {
        // "Visible to AI" isn't in this form, so it's left as it is.
        const id = Number(product.id);
        // Shown in the table right away, even if the image step below fails.
        onUpdated(await updateProduct(id, fields));
        if (form.image) {
          onUpdated(await uploadProductImage(id, form.image));
        } else if (form.imageRemoved && product.imageUrl) {
          onUpdated(await deleteProductImage(id));
        }
        // Saved: a second Save shouldn't upload or remove it again.
        setForm((current) => ({ ...current, image: null, imageRemoved: false }));
      } else {
        const created = await createProduct({
          ...fields,
          image_url: null, // set by the upload below
          visible_to_ai: true,
        });
        if (!form.image) {
          onCreated(created);
          return;
        }
        try {
          onCreated(await uploadProductImage(created.id, form.image));
        } catch (error) {
          // The product exists now, so add it to the table anyway.
          onCreated(created);
          window.alert(
            `The product was added, but its image wasn't saved: ${
              error instanceof Error ? error.message : "unknown error"
            }`,
          );
        }
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save the product",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    setIsDeleteDialogOpen(false);
    if (!product) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await deleteProduct(Number(product.id));
      // The page closes this panel, so there's no state to reset here.
      onDeleted(product.id);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not delete the product",
      );
      setIsSaving(false);
    }
  }

  function handleReset() {
    setForm(initialForm);
    setSaveError(null);
    setResetCount((count) => count + 1);
  }

  return (
    <div className="product-edit-section flex flex-col h-full bg-white rounded-lg shadow p-4">
      <h2 className="shrink-0 text-lg font-semibold pb-3 mb-4 border-b border-gray-200">
        {product ? "Edit Product" : "New Product"}
      </h2>

      {/* The AI description box grows/shrinks to fill the leftover height. */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col flex-1 min-h-0 gap-3"
      >
        <ImageUpload
          key={resetCount}
          label="Product image"
          src={product?.imageUrl}
          onChange={(file) =>
            setForm((current) => ({ ...current, image: file, imageRemoved: file === null }))
          }
        />

        <FormField label="Product name">
          {(id) => (
            <input
              id={id}
              type="text"
              required
              value={form.name}
              placeholder="e.g. Wireless Earbuds"
              onChange={(event) => updateField("name", event.target.value)}
              className={inputClassName}
            />
          )}
        </FormField>

        <div className="grid grid-cols-2 gap-4">
          <FormField label="Price">
            {(id) => (
              <input
                id={id}
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                required
                value={form.price}
                placeholder="0"
                onChange={(event) => updateField("price", event.target.value)}
                className={inputClassName}
              />
            )}
          </FormField>

          <FormField label="Stock">
            {(id) => (
              <input
                id={id}
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                required
                value={form.stock}
                placeholder="0"
                onChange={(event) => updateField("stock", event.target.value)}
                className={inputClassName}
              />
            )}
          </FormField>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField label="SKU">
            {(id) => (
              <input
                id={id}
                type="text"
                value={form.sku}
                placeholder="e.g. WE-001"
                onChange={(event) => updateField("sku", event.target.value)}
                className={inputClassName}
              />
            )}
          </FormField>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-gray-700">Category</span>
            <DropDown
              value={form.category}
              options={categoryOptions}
              placeholder="Select a category"
              onChange={(category) => updateField("category", category)}
            />
          </div>
        </div>

        <FormField
          label="Description for AI"
          className="flex-1 min-h-0"
          hint="What the AI assistant should know when answering customers — features, sizing, care, FAQs."
        >
          {(id, hintId) => (
            <textarea
              id={id}
              rows={2}
              aria-describedby={hintId}
              value={form.aiDescription}
              onChange={(event) =>
                updateField("aiDescription", event.target.value)
              }
              className={`${inputClassName} flex-1 min-h-12 resize-none`}
            />
          )}
        </FormField>

        {saveError && (
          <p role="alert" className="shrink-0 text-sm text-red-600">
            {saveError}
          </p>
        )}

        {/* Delete sits apart on the left so it's harder to hit by mistake. */}
        <div className="flex items-center justify-between shrink-0 gap-2 pt-3 border-t border-gray-200">
          {product && (
            <Button
              type="button"
              color="danger"
              disabled={isSaving}
              onClick={() => setIsDeleteDialogOpen(true)}
            >
              Delete
            </Button>
          )}
          <div className="flex gap-2 ml-auto">
            <Button type="button" color="clear" onClick={handleReset}>
              Reset
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? "Saving…"
                : product
                  ? "Save changes"
                  : "Add product"}
            </Button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        title="Delete product?"
        message="This will permanently remove the product. This can't be undone."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setIsDeleteDialogOpen(false)}
      />
    </div>
  );
}

export default ProductEditSidePanel;
