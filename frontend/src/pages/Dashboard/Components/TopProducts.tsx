import Panel from "@/components/ui/Panel";
import Thumbnail from "@/components/ui/Thumbnail";
import type { TopProduct } from "@/types/dashboard";
import { formatPrice } from "@/utils/format";
import { countOf } from "../utils";

export default function TopProducts({ products }: { products: TopProduct[] }) {
  return (
    <Panel>
      <h2 className="text-base font-semibold text-gray-800">Top products</h2>
      <p className="text-xs text-gray-500">By units ordered, without cancelled and returned</p>
      {products.length === 0 ? (
        <p className="py-8 text-sm text-center text-gray-500">No products ordered in this period.</p>
      ) : (
        <ol className="mt-2 divide-y divide-gray-100">
          {products.map((product) => (
            <li key={product.id} className="flex items-center gap-3 py-2.5 text-sm">
              <Thumbnail src={product.imageUrl} />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 truncate" title={product.name}>
                  {product.name}
                </p>
                <p className="text-xs text-gray-500">{countOf(product.unitsSold, "unit")}</p>
              </div>
              <span className="font-medium text-gray-900 tabular-nums">
                {formatPrice(product.amount)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
