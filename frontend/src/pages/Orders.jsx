import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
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

const STEPS = ["placed", "confirmed", "shipped", "delivered"];

const STATUS_STYLE = {
  placed: { bg: "#fef3c7", color: "#b45309", label: "Awaiting Confirmation" },
  confirmed: { bg: "#e0f2fe", color: "#0369a1", label: "Confirmed" },
  shipped: { bg: "#ede9fe", color: "#6d28d9", label: "Shipped" },
  delivered: { bg: "#dcfce7", color: "#15803d", label: "Delivered" },
  cancelled: { bg: "#fee2e2", color: "#b91c1c", label: "Cancelled" },
};

const BUYER_STATUS_MSG = {
  placed: {
    icon: Clock,
    bg: "#fffbeb",
    border: "#fde68a",
    color: "#92400e",
    text: "Waiting for the seller to confirm your order.",
  },
  confirmed: {
    icon: CheckCircle2,
    bg: "#f0f9ff",
    border: "#bae6fd",
    color: "#075985",
    text: "Seller has confirmed your order! Preparing for dispatch.",
  },
  shipped: {
    icon: Truck,
    bg: "#f5f3ff",
    border: "#ddd6fe",
    color: "#5b21b6",
    text: "Your order has been shipped and is on its way.",
  },
  delivered: {
    icon: Package,
    bg: "#f0fdf4",
    border: "#bbf7d0",
    color: "#166534",
    text: "Order delivered. Enjoy your purchase!",
  },
  cancelled: {
    icon: AlertCircle,
    bg: "#fef2f2",
    border: "#fecaca",
    color: "#991b1b",
    text: "This order was cancelled.",
  },
};

const NEXT_STATUS = {
  placed: { value: "confirmed", label: "Confirm Order", icon: CheckCircle2 },
  confirmed: { value: "shipped", label: "Mark Shipped", icon: Truck },
  shipped: { value: "delivered", label: "Mark Delivered", icon: Package },
};

export default function Orders({ seller = false }) {
  const { request, notify, refreshCounts } = useApp();
  const endpoint = seller ? API.sellerOrders : API.myOrders;
  const { result, loading, error, reload } = useQuery(endpoint);

  const [openId, setOpenId] = useState(null);
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState("");

  if (loading) return <Loading label="Loading orders..." />;

  const allOrders = rowsOf(result, "orders");
  const pendingCount = allOrders.filter((o) => o.status === "placed").length;

  const orders =
    filter === "all"
      ? allOrders
      : allOrders.filter((o) => o.status === filter);

  const totalRevenuePaise = allOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.totalPaise || 0), 0);

  async function cancelOrder(id) {
    setBusyId(id);
    try {
      await request(API.cancelOrder(id), { method: "PATCH" });
      notify("Order cancelled");
      await reload();
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId("");
    }
  }

  async function updateStatus(id, status) {
    setBusyId(id);
    try {
      await request(API.orderStatus(id), {
        method: "PATCH",
        body: { status },
      });
      notify(`Order marked as ${status}. Buyer will be notified!`);
      await reload();
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId("");
    }
  }

  function copyOrderId(id, e) {
    e.stopPropagation();
    navigator.clipboard?.writeText(id);
    notify("Order ID copied!");
  }

  return (
    <div className="space-y-6">
      <Heading
        title={seller ? "Seller Orders" : "My Orders"}
        subtitle={
          seller
            ? "Confirm new orders promptly so buyers know their purchase is accepted"
            : "Track whether your order is confirmed, shipped, or delivered"
        }
      >
        {seller && (
          <Link to="/seller" className="btn btn-outline btn-small">
            <ArrowLeft size={15} /> Back to Dashboard
          </Link>
        )}
      </Heading>

      {/* Alert Banner for Seller when new orders need confirmation */}
      {seller && pendingCount > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
          style={{
            background: "#fff7ed",
            border: "1px solid #fdba74",
            color: "#9a3412",
          }}
        >
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle size={18} />
            <span>
              You have <strong>{pendingCount}</strong> new order
              {pendingCount > 1 ? "s" : ""} waiting for your confirmation.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-small"
            style={{ background: "#ea580c", borderColor: "#ea580c" }}
            onClick={() => setFilter("placed")}
          >
            Show Pending Orders
          </button>
        </div>
      )}

      {/* Summary Strip for Sellers */}
      {seller && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="panel" style={{ padding: "14px 18px" }}>
            <p className="muted text-xs">Total Orders</p>
            <strong className="text-xl">{allOrders.length}</strong>
          </div>
          <div className="panel" style={{ padding: "14px 18px" }}>
            <p className="muted text-xs">Needs Confirmation</p>
            <strong className="text-xl text-amber-700">{pendingCount}</strong>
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
      )}

      {/* Status Filter Tabs */}
      {allOrders.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {["all", "placed", "confirmed", "shipped", "delivered", "cancelled"].map(
            (st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-small ${filter === st ? "" : "btn-outline"}`}
                onClick={() => setFilter(st)}
              >
                {st === "all"
                  ? "All"
                  : st === "placed"
                    ? `Pending (${pendingCount})`
                    : st.charAt(0).toUpperCase() + st.slice(1)}
              </button>
            )
          )}
        </div>
      )}

      <ErrorMessage error={error} />

      {orders.length === 0 ? (
        <Empty text="No orders found for this filter." />
      ) : (
        <div className="space-y-4">
          {orders.map((order, idx) => {
            const isOpen =
              openId === order._id || (openId === null && idx === 0);
            const st = STATUS_STYLE[order.status] || {
              bg: "#f3f4f6",
              color: "#374151",
              label: order.status || "Placed",
            };
            const buyerNote = BUYER_STATUS_MSG[order.status];
            const currentStepIdx = STEPS.indexOf(order.status);
            const nextAction = NEXT_STATUS[order.status];
            const itemCount = (order.items || []).reduce(
              (sum, i) => sum + Number(i.quantity || 1),
              0
            );
            const buyerName = order.buyerId?.firstName
              ? `${order.buyerId.firstName} ${order.buyerId.lastName || ""}`.trim()
              : order.shippingAddress?.fullName || "Buyer";
            const addr = order.shippingAddress;

            return (
              <article
                key={order._id}
                className="panel order-card overflow-hidden"
                style={{
                  padding: 0,
                  borderColor:
                    seller && order.status === "placed" ? "#fdba74" : undefined,
                }}
              >
                {/* Clickable Summary Header */}
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? "" : order._id)}
                  className="w-full text-left p-4 flex flex-wrap justify-between items-center gap-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm text-gray-900">
                        Order #{order._id.slice(-8).toUpperCase()}
                      </strong>
                      <span
                        className="tag-inline"
                        style={{ background: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                      <span className="muted text-xs">
                        {itemCount} item{itemCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="muted text-xs">
                      {new Date(order.createdAt).toLocaleString()} ·{" "}
                      {(order.paymentMethod || "cod").toUpperCase()}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <strong className="text-base text-[#0f5f47]">
                      {money(order.totalPaise)}
                    </strong>
                    {isOpen ? (
                      <ChevronUp size={18} className="text-gray-500" />
                    ) : (
                      <ChevronDown size={18} className="text-gray-500" />
                    )}
                  </div>
                </button>

                {/* Expanded Order Details */}
                {isOpen && (
                  <div className="border-t border-gray-100 p-4 space-y-4 bg-gray-50/40">
                    {/* Clear Buyer Confirmation Banner */}
                    {!seller && buyerNote && (
                      <div
                        className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium"
                        style={{
                          background: buyerNote.bg,
                          border: `1px solid ${buyerNote.border}`,
                          color: buyerNote.color,
                        }}
                      >
                        <buyerNote.icon size={15} className="shrink-0" />
                        <span>{buyerNote.text}</span>
                      </div>
                    )}

                    {/* Status Progress Timeline */}
                    {order.status !== "cancelled" && (
                      <div className="grid grid-cols-4 gap-2 text-center">
                        {STEPS.map((step, sIdx) => {
                          const done = currentStepIdx >= sIdx;
                          return (
                            <div key={step} className="space-y-1">
                              <div
                                className="h-1.5 rounded-full"
                                style={{
                                  backgroundColor: done ? "#0f5f47" : "#e5e7eb",
                                }}
                              />
                              <span
                                className={`text-[11px] capitalize ${
                                  done
                                    ? "font-semibold text-[#0f5f47]"
                                    : "text-gray-400"
                                }`}
                              >
                                {step}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Line Items */}
                    <div className="space-y-2.5">
                      {(order.items || []).map((item, i) => {
                        const product =
                          typeof item.productId === "object" &&
                          item.productId !== null
                            ? item.productId
                            : null;
                        const pid = idOf(product) || idOf(item.productId) || "";
                        const lineTotal =
                          item.subtotalPaise ??
                          (item.unitPricePaise ?? item.pricePaise ?? 0) *
                            (item.quantity || 1);

                        return (
                          <div
                            key={pid || i}
                            className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-gray-200"
                          >
                            <Link
                              to={pid ? `/product/${pid}` : "#"}
                              className="w-16 h-16 shrink-0 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 block"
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
                                {pid && (
                                  <ExternalLink
                                    size={12}
                                    className="opacity-60"
                                  />
                                )}
                              </Link>
                              <p className="muted text-xs mt-0.5">
                                Qty: <strong>{item.quantity || 1}</strong>
                              </p>
                            </div>

                            <strong className="text-sm shrink-0">
                              {money(lineTotal)}
                            </strong>
                          </div>
                        );
                      })}
                    </div>

                    {/* Address, Buyer Info & Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-200">
                      <div className="text-xs text-gray-600 space-y-1">
                        {seller && (
                          <p className="flex items-center gap-1.5">
                            <User size={13} className="text-[#0f5f47]" />
                            Buyer: <strong>{buyerName}</strong>
                            {addr?.phone ? ` · ${addr.phone}` : ""}
                          </p>
                        )}
                        {addr && (
                          <p className="flex items-start gap-1.5">
                            <MapPin
                              size={13}
                              className="mt-0.5 shrink-0 text-[#0f5f47]"
                            />
                            <span>
                              {!seller && addr.fullName ? (
                                <strong>{addr.fullName} · </strong>
                              ) : null}
                              {addr.street}, {addr.city}, {addr.state} -{" "}
                              {addr.postalCode}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          className="btn btn-small btn-outline"
                          onClick={(e) => copyOrderId(order._id, e)}
                        >
                          <Copy size={13} /> Copy Order ID
                        </button>

                        {!seller &&
                          ["placed", "confirmed"].includes(order.status) && (
                            <button
                              type="button"
                              className="btn btn-small btn-danger"
                              disabled={busyId === order._id}
                              onClick={() => cancelOrder(order._id)}
                            >
                              Cancel Order
                            </button>
                          )}

                        {seller && nextAction && (
                          <button
                            type="button"
                            className="btn btn-small"
                            disabled={busyId === order._id}
                            onClick={() =>
                              updateStatus(order._id, nextAction.value)
                            }
                          >
                            <nextAction.icon size={15} />
                            {busyId === order._id
                              ? "Updating..."
                              : nextAction.label}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}