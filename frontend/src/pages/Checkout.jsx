import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CreditCard, Truck } from "lucide-react";

import { API, idOf, money, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  ErrorMessage,
  Heading,
  Loading,
} from "../components/common/UI.jsx";

export default function Checkout() {
  const navigate = useNavigate();
  const { request, notify } = useApp();

  const { result: cartRes, loading: cartLoading } = useQuery(API.cart);
  const { result: addrRes, loading: addrLoading } = useQuery(API.addresses);

  const [selectedAddress, setSelectedAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (cartLoading || addrLoading) {
    return <Loading label="Preparing checkout..." />;
  }

  const rawItems = rowsOf(cartRes, "items");
  const addresses = rowsOf(addrRes, "addresses");

  const items = rawItems
    .map((item) => {
      const product =
        typeof item.productId === "object" && item.productId !== null
          ? item.productId
          : typeof item.product === "object" && item.product !== null
            ? item.product
            : null;

      const productId = idOf(product) || idOf(item.productId) || "";
      const pricePaise = Number(product?.pricePaise ?? item.pricePaise ?? NaN);
      const quantity = Number(item.quantity || 1);

      return {
        productId,
        name: product?.name || item.name || "Product",
        pricePaise: Number.isFinite(pricePaise) ? Math.round(pricePaise) : 0,
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
        hasValidPrice: Number.isFinite(pricePaise) && pricePaise > 0,
      };
    })
    .filter((i) => i.productId);

  const activeAddressId =
    selectedAddress ||
    addresses.find((a) => a.isDefault)?._id ||
    addresses[0]?._id ||
    "";

  const totalPaise = items.reduce(
    (sum, item) => sum + item.pricePaise * item.quantity,
    0
  );

  const hasInvalidItem = items.some((i) => !i.hasValidPrice);

  async function placeOrder(e) {
    e.preventDefault();
    setError("");

    if (!activeAddressId) {
      return setError("Please add and select a delivery address.");
    }

    if (hasInvalidItem) {
      return setError(
        "One or more items in your cart are unavailable or missing a price. Please remove them and try again."
      );
    }

    setBusy(true);
    try {
      const idempotencyKey = `tn_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 12)}`;

      await request(API.orders, {
        method: "POST",
        body: {
          addressId: activeAddressId,
          paymentMethod: "cod",
          idempotencyKey,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: Number(item.quantity),
            expectedPricePaise: Number(item.pricePaise),
          })),
        },
      });

      notify("Order placed successfully!");
      navigate("/orders");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="empty">
        <p>Your cart is empty. Add items before checking out.</p>
        <Link to="/shop" className="btn">
          Browse Marketplace
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Heading
        title="Checkout & Payment"
        subtitle="Select your delivery address and confirm your payment method"
      />
      <ErrorMessage error={error} />

      <form onSubmit={placeOrder} className="two-columns">
        <div className="flex flex-col gap-5">
          {/* Address Selection */}
          <div className="panel">
            <h2>1. Delivery Address</h2>
            {addresses.length === 0 ? (
              <div>
                <p className="muted mb-3">No saved addresses found.</p>
                <Link to="/account" className="btn btn-small btn-outline">
                  Add address in Account
                </Link>
              </div>
            ) : (
              addresses.map((addr) => (
                <label
                  key={addr._id}
                  className="address-card cursor-pointer"
                  style={{ flexDirection: "row", alignItems: "flex-start" }}
                >
                  <input
                    type="radio"
                    name="address"
                    checked={activeAddressId === addr._id}
                    onChange={() => setSelectedAddress(addr._id)}
                  />
                  <div>
                    <strong>{addr.fullName}</strong> · {addr.phone}
                    <p className="muted">
                      {addr.street}, {addr.city}, {addr.state} -{" "}
                      {addr.postalCode}
                    </p>
                  </div>
                </label>
              ))
            )}
          </div>

          {/* Payment Method Selection */}
          <div className="panel">
            <h2>2. Payment Method</h2>
            <label
              className="address-card cursor-pointer"
              style={{ flexDirection: "row", alignItems: "flex-start" }}
            >
              <input type="radio" name="payment" checked readOnly />
              <div className="flex items-start gap-2">
                <Truck size={18} className="mt-0.5 text-[#0f5f47]" />
                <div>
                  <strong>Cash on Delivery (COD)</strong>
                  <p className="muted">
                    Pay in cash or UPI directly when your order arrives.
                  </p>
                </div>
              </div>
            </label>

            <label
              className="address-card opacity-60"
              style={{ flexDirection: "row", alignItems: "flex-start" }}
            >
              <input type="radio" name="payment" disabled />
              <div className="flex items-start gap-2">
                <CreditCard size={18} className="mt-0.5" />
                <div>
                  <strong>Online Payment (UPI / Card / Razorpay)</strong>
                  <p className="muted">Coming soon — not enabled yet.</p>
                </div>
              </div>
            </label>
          </div>
        </div>

        {/* Order Summary */}
        <div className="panel summary">
          <h2>Order Summary</h2>
          {items.map((item) => (
            <div key={item.productId} className="flex justify-between text-sm">
              <span>
                {item.name} × {item.quantity}
              </span>
              <span>
                {item.hasValidPrice
                  ? money(item.pricePaise * item.quantity)
                  : "Unavailable"}
              </span>
            </div>
          ))}
          <div className="summary-total">
            <strong>Total (COD)</strong>
            <strong>{money(totalPaise)}</strong>
          </div>
          <button
            className="btn"
            disabled={busy || addresses.length === 0 || hasInvalidItem}
          >
            {busy ? "Placing order..." : "Confirm & Place Order"}
          </button>
        </div>
      </form>
    </div>
  );
}