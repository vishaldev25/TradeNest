import { Link } from "react-router-dom";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";

import { API, idOf, money, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  ErrorMessage,
  Heading,
  Loading,
  ProductImage,
} from "../components/common/UI.jsx";

export default function Cart() {
  const { request, notify, refreshCounts } = useApp();
  const { result, loading, error, reload } = useQuery(API.cart);

  if (loading) return <Loading label="Loading cart..." />;

  const rawItems = rowsOf(result, "items");

  const items = rawItems
    .map((item) => {
      const product =
        typeof item.productId === "object" && item.productId !== null
          ? item.productId
          : typeof item.product === "object" && item.product !== null
            ? item.product
            : null;

      const productId = idOf(product) || idOf(item.productId) || "";
      const pricePaise = Number(product?.pricePaise ?? item.pricePaise ?? 0);
      const quantity = Number(item.quantity || 1);

      return {
        raw: item,
        product,
        productId,
        name: product?.name || item.name || "Unavailable listing",
        type: product?.type || "new",
        pricePaise,
        quantity,
        subtotalPaise: pricePaise * quantity,
      };
    })
    .filter((i) => i.productId);

  const subtotal = items.reduce((sum, i) => sum + i.subtotalPaise, 0);

  async function updateQty(productId, quantity) {
    if (quantity < 1) return removeItem(productId);
    try {
      await request(API.cartItem(productId), {
        method: "PUT",
        body: { quantity },
      });
      await reload();
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    }
  }

  async function removeItem(productId) {
    try {
      await request(API.cartItem(productId), { method: "DELETE" });
      notify("Item removed from cart");
      await reload();
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div>
      <Heading
        title="Shopping Cart"
        subtitle={`${items.length} item${items.length === 1 ? "" : "s"} in your cart`}
      />

      <ErrorMessage error={error} />

      {items.length === 0 ? (
        <div className="empty">
          <ShoppingCart size={38} />
          <p>Your cart is empty.</p>
          <Link to="/shop" className="btn">
            Browse Marketplace
          </Link>
        </div>
      ) : (
        <div className="two-columns">
          <div className="panel">
            {items.map((item) => (
              <div key={item.productId} className="cart-row">
                <ProductImage product={item.product} />
                <div className="flex-1 min-w-0">
                  <Link
                    to={`/product/${item.productId}`}
                    className="product-name"
                  >
                    {item.name}
                  </Link>
                  <p className="muted">
                    {item.pricePaise > 0
                      ? money(item.pricePaise)
                      : "Price unavailable"}
                  </p>
                  <div className="quantity">
                    <button
                      type="button"
                      onClick={() =>
                        updateQty(item.productId, item.quantity - 1)
                      }
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateQty(item.productId, item.quantity + 1)
                      }
                      aria-label="Increase quantity"
                      disabled={item.type === "used"}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold text-sm mb-2">
                    {money(item.subtotalPaise)}
                  </p>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => removeItem(item.productId)}
                    aria-label="Remove item"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="panel summary">
            <h2>Order Summary</h2>
            <div className="flex justify-between text-sm">
              <span className="muted">Subtotal ({items.length} items)</span>
              <span>{money(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="muted">Payment method</span>
              <span>Cash on Delivery</span>
            </div>
            <div className="summary-total">
              <strong>Total</strong>
              <strong>{money(subtotal)}</strong>
            </div>
            <Link to="/checkout" className="btn">
              Proceed to Checkout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}