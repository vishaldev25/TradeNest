import { Link } from "react-router-dom";
import { Heart, ShoppingCart, Trash2 } from "lucide-react";

import { API, idOf, money, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  ErrorMessage,
  Heading,
  Loading,
  ProductImage,
} from "../components/common/UI.jsx";

export default function Wishlist() {
  const { request, notify, refreshCounts } = useApp();
  const { result, loading, error, reload } = useQuery(API.wishlist);

  if (loading) return <Loading label="Loading saved items..." />;

  const rawItems = rowsOf(result, "items");

  const items = rawItems
    .map((entry) => {
      const product =
        typeof entry?.productId === "object" && entry.productId !== null
          ? entry.productId
          : typeof entry?.product === "object" && entry.product !== null
            ? entry.product
            : entry;

      const productId = idOf(product) || idOf(entry?.productId) || "";
      const name = product?.name || "Unavailable listing";
      const pricePaise = Number(product?.pricePaise ?? entry?.pricePaise ?? 0);
      const isSold = product?.stock === 0 || product?.status === "sold";
      const isUnavailable =
        !product?.name || product?.status === "archived" || pricePaise <= 0;

      return {
        product,
        productId,
        name,
        pricePaise,
        isSold,
        isUnavailable,
      };
    })
    .filter((i) => i.productId);

  async function addToCart(productId) {
    try {
      await request(API.cartItem(productId), {
        method: "PUT",
        body: { quantity: 1 },
      });
      notify("Added to cart");
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    }
  }

  async function removeFromWishlist(productId) {
    try {
      await request(API.wishlistItem(productId), { method: "DELETE" });
      notify("Removed from wishlist");
      await reload();
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div>
      <Heading
        title="Saved Items"
        subtitle="Products you've bookmarked"
      />

      <ErrorMessage error={error} />

      {items.length === 0 ? (
        <div className="empty">
          <Heart size={38} />
          <p>No saved items yet.</p>
          <Link to="/shop" className="btn">
            Browse Marketplace
          </Link>
        </div>
      ) : (
        <div className="product-grid">
          {items.map((item) => (
            <article
              key={item.productId}
              className={`product-card ${
                item.isSold || item.isUnavailable ? "opacity-75" : ""
              }`}
            >
              <div className="product-media">
                <Link to={`/product/${item.productId}`}>
                  <ProductImage product={item.product} />
                </Link>

                {item.isSold && (
                  <span
                    className="tag"
                    style={{ background: "#dc2626", color: "#ffffff" }}
                  >
                    SOLD
                  </span>
                )}
                {!item.isSold && item.isUnavailable && (
                  <span
                    className="tag"
                    style={{ background: "#6b7280", color: "#ffffff" }}
                  >
                    UNAVAILABLE
                  </span>
                )}
              </div>

              <div className="product-info">
                <Link
                  to={`/product/${item.productId}`}
                  className="product-name"
                >
                  {item.name}
                </Link>

                <strong className="price">
                  {item.pricePaise > 0 ? money(item.pricePaise) : "Price N/A"}
                </strong>

                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    className="btn btn-small flex-1"
                    disabled={item.isSold || item.isUnavailable}
                    onClick={() => addToCart(item.productId)}
                  >
                    <ShoppingCart size={15} />{" "}
                    {item.isSold ? "Sold Out" : "Add"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-outline"
                    onClick={() => removeFromWishlist(item.productId)}
                    aria-label="Remove from wishlist"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}