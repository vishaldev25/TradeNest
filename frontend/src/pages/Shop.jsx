import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { API, productQuery, rowsOf } from "../api.js";
import { useQuery } from "../hooks/useQuery.js";
import { ProductCard } from "../components/common/ProductCard.jsx";
import {
  Empty,
  ErrorMessage,
  Heading,
  Loading,
} from "../components/common/UI.jsx";

export default function Shop() {
  const [params, setParams] = useSearchParams();

  const search = params.get("search") || "";
  const type = params.get("type") || "";
  const categoryId = params.get("categoryId") || "";
  const sort = params.get("sort") || "latest";
  const page = Number(params.get("page") || 1);

  const { result: catRes } = useQuery(API.categories, true);
  const { result, loading, error } = useQuery(
    productQuery({ search, type, categoryId, sort, page }),
    true
  );

  const categories = rowsOf(catRes, "categories");
  const products = rowsOf(result, "products");
  const pagination = result?.pagination || { page: 1, totalPages: 1, total: 0 };

  function updateFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.set("page", "1");
    setParams(next);
  }

  return (
    <div>
      <Heading
        title={search ? `Results for "${search}"` : "Marketplace"}
        subtitle={`${pagination.total || products.length} listings available`}
      />

      <div className="filter-bar">
        <select
          value={type}
          onChange={(e) => updateFilter("type", e.target.value)}
          aria-label="Filter by condition type"
        >
          <option value="">All types (New & Used)</option>
          <option value="new">Brand New</option>
          <option value="used">Pre-owned</option>
        </select>

        <select
          value={categoryId}
          onChange={(e) => updateFilter("categoryId", e.target.value)}
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {categories.map((cat) => (
            <option key={cat._id} value={cat._id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={sort}
          onChange={(e) => updateFilter("sort", e.target.value)}
          aria-label="Sort listings"
        >
          <option value="latest">Newest first</option>
          <option value="price-low">Price: Low to High</option>
          <option value="price-high">Price: High to Low</option>
        </select>

        {(search || type || categoryId) && (
          <button
            className="btn btn-small btn-outline"
            onClick={() => setParams({})}
          >
            Clear filters
          </button>
        )}
      </div>

      <ErrorMessage error={error} />

      {loading ? (
        <Loading label="Loading listings..." />
      ) : products.length === 0 ? (
        <Empty text="No products match your filters. Try adjusting your search." />
      ) : (
        <>
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="pagination">
              <button
                className="btn btn-small btn-outline"
                disabled={page <= 1}
                onClick={() => updateFilter("page", String(page - 1))}
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span className="muted">
                Page {page} of {pagination.totalPages}
              </span>
              <button
                className="btn btn-small btn-outline"
                disabled={page >= pagination.totalPages}
                onClick={() => updateFilter("page", String(page + 1))}
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}