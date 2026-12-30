import { Link } from "react-router-dom";
import { Heart, MapPin } from "lucide-react";

import { API, money } from "../../api.js";
import { useApp } from "../../context/AppContext.jsx";
import { ProductImage } from "./UI.jsx";

export function ProductCard({ product }) {
  const { request, isSignedIn, notify, refreshCounts } = useApp();
  const isSold = product.stock === 0 || product.status === "sold";

  async function addWishlist() {
    if (!isSignedIn) {
      return notify("Please sign in first");
    }

    try {
      await request(API.wishlistItem(product._id), {
        method: "PUT",
      });
      notify("Saved to wishlist");
      refreshCounts?.();
    } catch (error) {
      notify(error.message);
    }
  }

  return (
    <article className={`product-card ${isSold ? "opacity-75" : ""}`}>
      <div className="product-media">
        <Link to={`/product/${product._id}`}>
          <ProductImage product={product} />
        </Link>

        {isSold ? (
          <span
            className="tag"
            style={{ background: "#dc2626", color: "#ffffff" }}
          >
            SOLD
          </span>
        ) : (
          <span className={`tag ${product.type}`}>
            {product.type === "used" ? "Pre-owned" : "New"}
          </span>
        )}

        <button
          className="favorite-btn"
          onClick={addWishlist}
          aria-label="Save to wishlist"
        >
          <Heart size={18} />
        </button>
      </div>

      <div className="product-info">
        {product.brand && <p className="muted">{product.brand}</p>}

        <Link className="product-name" to={`/product/${product._id}`}>
          {product.name}
        </Link>

        <strong className="price">{money(product.pricePaise)}</strong>

        {product.location && (
          <p className="muted flex items-center gap-1">
            <MapPin size={13} />
            {product.location}
          </p>
        )}

        {isSold ? (
          <span className="text-red-600 text-xs font-bold">Sold out</span>
        ) : (
          product.negotiable && (
            <span className="muted text-xs">Price negotiable</span>
          )
        )}
      </div>
    </article>
  );
}