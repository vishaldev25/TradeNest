import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Package,
  Truck,
  User,
} from "lucide-react";

import { API, idOf, money, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  Empty,
  ErrorMessage,
  Heading,
  Loading,
  ProductImage,
} from "../components/common/UI.jsx";

const STATUS_STYLE = {
  placed: { bg: "#fef3c7", color: "#b45309", label: "Placed" },
  confirmed: { bg: "#e0f2fe", color: "#0369a1", label: "Confirmed" },
  shipped: { bg: "#ede9fe", color: "#6d28d9", label: "Shipped" },
  delivered: { bg: "#dcfce7", color: "#15803d", label: "Delivered" },
  cancelled: { bg: "#fee2e2", color: "#b91c1c", label: "Cancelled" },
};

const NEXT_STATUS = {
  placed: { value: "confirmed", label: "Confirm Order", icon: CheckCircle2 },
  confirmed: { value: "shipped", label: "Mark Shipped", icon: Truck },
  shipped: { value: "delivered", label: "Mark Delivered", icon: Package },
};

export default function SellerOrders() {
  const { request, notify } = useApp();
  const { result, loading, error, reload } = useQuery(API.sellerOrders);
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState("");

  if (loading) return <Loading label="Loading seller orders..." />;

  const allOrders = rowsOf(result, "orders");
  const filteredOrders =
    filter === "all"
      ? allOrders
      : allOrders.filter((o) => o.status === filter);

  const totalRevenuePaise = allOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.totalPaise || 0), 0);

  async function updateStatus(orderId, status) {
    setBusyId(orderId);
    try {
      await request(`${API.orders}/${orderId}/status`, {
        method: "PATCH",
        body: { status },
      });
      notify(`Order marked as ${status}`);
      reload();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-6">
      <Heading
        title="Seller Orders"
        subtitle="See exactly what buyers purchased, shipping details, and update fulfillment status"
      >
        <Link to="/seller" className="btn btn-outline btn-small">
          <ArrowLeft size={15} /> Back to Dashboard
        </Link>
      </Heading>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Total Orders</p>
          <strong className="text-xl">{allOrders.length}</strong>
        </div>
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Pending / Placed</p>
          <strong className="text-xl text-amber-700">
            {allOrders.filter((o) => o.status === "placed").length}
          </strong>
        </div>
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Delivered</p>
          <strong className="text-xl text-green-700">
            {allOrders.filter((o) => o.status === "delivered").length}
          </strong>
        </div>
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Total Sales</p>
          <strong className="text-xl text-[#0f5f47]">
            {money(totalRevenuePaise)}
          </strong>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {["all", "placed", "confirmed", "shipped", "delivered", "cancelled"].map(
          (st) => (
            <button
              key={st}
              type="button"
              className={`btn btn-small ${filter === st ? "" : "btn-outline"}`}
              onClick={() => setFilter(st)}
            >
              {st === "all" ? "All" : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          )
        )}
      </div>

      <ErrorMessage error={error} />

      {filteredOrders.length === 0 ? (
        <Empty text="No seller orders match this filter yet." />
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const st = STATUS_STYLE[order.status] || {
              bg: "#f3f4f6",
              color: "#374151",
              label: order.status || "Unknown",
            };
            const buyerName = order.buyerId?.firstName
              ? `${order.buyerId.firstName} ${order.buyerId.lastName || ""}`.trim()
              : order.shippingAddress?.fullName || "Buyer";
            const addr = order.shippingAddress;
            const nextAction = NEXT_STATUS[order.status];

            return (
              <article
                key={order._id}
                className="panel space-y-4"
                style={{ padding: "18px" }}
              >
                {/* Order Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm text-gray-900">
                        Order #{order._id.slice(-6).toUpperCase()}
                      </strong>
                      <span
                        className="tag-inline"
                        style={{ background: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                    </div>
                    <p className="muted text-xs mt-0.5">
                      {order.createdAt
                        ? new Date(order.createdAt).toLocaleString()
                        : ""}{" "}
                      · Payment:{" "}
                      <strong>
                        {(order.paymentMethod || "cod").toUpperCase()}
                      </strong>
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="muted text-xs">Order Total</p>
                    <strong className="text-base text-[#0f5f47]">
                      {money(order.totalPaise)}
                    </strong>
                  </div>
                </div>

                {/* Purchased Items */}
                <div className="space-y-3">
                  {(order.items || []).map((item, idx) => {
                    const product =
                      typeof item.productId === "object" &&
                      item.productId !== null
                        ? item.productId
                        : null;
                    const pid = idOf(product) || idOf(item.productId) || "";
                    const unitPrice =
                      item.unitPricePaise ?? item.pricePaise ?? 0;

                    return (
                      <div
                        key={pid || idx}
                        className="flex items-center gap-3 p-2.5 rounded-xl bg-gray-50 border border-gray-100"
                      >
                        <Link
                          to={pid ? `/product/${pid}` : "#"}
                          className="w-16 h-16 shrink-0 rounded-lg overflow-hidden bg-white border border-gray-200 block"
                        >
                          <ProductImage
                            product={product}
                            className="w-full h-full object-cover block"
                          />
                        </Link>
                        <div className="flex-1 min-w-0">
                          <Link
                            to={pid ? `/product/${pid}` : "#"}
                            className="font-medium text-sm text-gray-900 hover:underline flex items-center gap-1 truncate"
                          >
                            {item.name || product?.name || "Product"}
                            {pid && <ExternalLink size={12} className="opacity-60" />}
                          </Link>
                          <p className="muted text-xs mt-0.5">
                            Qty: <strong>{item.quantity || 1}</strong> ×{" "}
                            {money(unitPrice)}
                          </p>
                        </div>
                        <strong className="text-sm shrink-0">
                          {money(unitPrice * (item.quantity || 1))}
                        </strong>
                      </div>
                    );
                  })}
                </div>

                {/* Buyer & Shipping Footer */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-100">
                  <div className="text-xs text-gray-600 space-y-1">
                    <p className="flex items-center gap-1.5">
                      <User size={13} className="text-[#0f5f47]" />
                      Buyer: <strong>{buyerName}</strong>
                      {addr?.phone ? ` · ${addr.phone}` : ""}
                    </p>
                    {addr && (
                      <p className="flex items-start gap-1.5">
                        <MapPin size={13} className="mt-0.5 shrink-0 text-[#0f5f47]" />
                        <span>
                          {addr.street}, {addr.city}, {addr.state} -{" "}
                          {addr.postalCode}
                        </span>
                      </p>
                    )}
                  </div>

                  {nextAction && (
                    <button
                      type="button"
                      className="btn btn-small shrink-0"
                      disabled={busyId === order._id}
                      onClick={() => updateStatus(order._id, nextAction.value)}
                    >
                      <nextAction.icon size={15} />
                      {busyId === order._id ? "Updating..." : nextAction.label}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}