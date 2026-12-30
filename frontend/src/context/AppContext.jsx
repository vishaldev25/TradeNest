import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "@clerk/react";
import { X } from "lucide-react";

import { API, apiRequest, dataOf, rowsOf } from "../api.js";

const AppContext = createContext(null);

export const useApp = () => useContext(AppContext);

const STATUS_LABELS = {
  placed: "Placed (Awaiting seller confirmation)",
  confirmed: "Confirmed by the seller!",
  shipped: "Shipped and on the way!",
  delivered: "Delivered!",
  cancelled: "Cancelled",
};

export function AppProvider({ children }) {
  const { getToken, isLoaded, isSignedIn, userId } = useAuth();

  const [profile, setProfile] = useState(null);
  const [syncError, setSyncError] = useState("");
  const [toast, setToast] = useState("");
  const [counts, setCounts] = useState({
    cartCount: 0,
    wishlistCount: 0,
    unreadChatCount: 0,
    pendingSellerOrdersCount: 0,
    activeBuyerOrdersCount: 0,
  });

  const toastTimer = useRef(null);
  // Track previous order statuses to trigger instant alert toasts on change
  const prevBuyerOrderStatuses = useRef(null);
  const prevPendingSellerCount = useRef(null);

  const notify = useCallback((message) => {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  }, []);

  const request = useCallback(
    async (path, { publicRequest = false, ...options } = {}) => {
      const token = publicRequest ? null : await getToken();

      if (!publicRequest && !token) {
        throw new Error("Please sign in to continue");
      }

      return apiRequest(path, {
        ...options,
        token,
      });
    },
    [getToken]
  );

  const syncUser = useCallback(async () => {
    setSyncError("");

    try {
      const result = await request(API.sync, { method: "POST" });
      const data = dataOf(result);
      setProfile(data.user || data);
    } catch (error) {
      setSyncError(error.message);
    }
  }, [request]);

  const refreshCounts = useCallback(async () => {
    if (!isLoaded || !isSignedIn) {
      setCounts({
        cartCount: 0,
        wishlistCount: 0,
        unreadChatCount: 0,
        pendingSellerOrdersCount: 0,
        activeBuyerOrdersCount: 0,
      });
      prevBuyerOrderStatuses.current = null;
      prevPendingSellerCount.current = null;
      return;
    }

    try {
      const [cartRes, wishRes, convRes, myOrdersRes, sellerOrdersRes] =
        await Promise.allSettled([
          request(API.cart),
          request(API.wishlist),
          request(API.conversations),
          request(API.myOrders),
          request(API.sellerOrders),
        ]);

      const cartItems =
        cartRes.status === "fulfilled" ? rowsOf(cartRes.value, "items") : [];
      const wishItems =
        wishRes.status === "fulfilled" ? rowsOf(wishRes.value, "items") : [];
      const convs =
        convRes.status === "fulfilled"
          ? rowsOf(convRes.value, "conversations")
          : [];
      const myOrders =
        myOrdersRes.status === "fulfilled"
          ? rowsOf(myOrdersRes.value, "orders")
          : [];
      const sellerOrders =
        sellerOrdersRes.status === "fulfilled"
          ? rowsOf(sellerOrdersRes.value, "orders")
          : [];

      const pendingSellerOrdersCount = sellerOrders.filter(
        (o) => o.status === "placed"
      ).length;

      const activeBuyerOrdersCount = myOrders.filter((o) =>
        ["placed", "confirmed", "shipped"].includes(o.status)
      ).length;

      // Notify seller if a new order arrives needing confirmation
      if (
        prevPendingSellerCount.current !== null &&
        pendingSellerOrdersCount > prevPendingSellerCount.current
      ) {
        const diff = pendingSellerOrdersCount - prevPendingSellerCount.current;
        notify(
          `New order${diff > 1 ? "s" : ""} received! (${pendingSellerOrdersCount} awaiting confirmation)`
        );
      }
      prevPendingSellerCount.current = pendingSellerOrdersCount;

      // Notify buyer whenever a seller confirms/ships/delivers/cancels an order
      const nextStatusMap = {};
      for (const order of myOrders) {
        nextStatusMap[order._id] = order.status;
        if (prevBuyerOrderStatuses.current !== null) {
          const oldStatus = prevBuyerOrderStatuses.current[order._id];
          if (oldStatus && oldStatus !== order.status) {
            const label = STATUS_LABELS[order.status] || order.status;
            notify(
              `Order #${order._id.slice(-8).toUpperCase()}: ${label}`
            );
          }
        }
      }
      prevBuyerOrderStatuses.current = nextStatusMap;

      setCounts({
        cartCount: cartItems.reduce(
          (sum, item) => sum + Number(item.quantity || 1),
          0
        ),
        wishlistCount: wishItems.length,
        unreadChatCount: convs.reduce(
          (sum, conv) => sum + Number(conv.unreadCount || 0),
          0
        ),
        pendingSellerOrdersCount,
        activeBuyerOrdersCount,
      });
    } catch {
      // Keep existing badge counts intact on transient errors
    }
  }, [isLoaded, isSignedIn, request, notify]);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      syncUser();
    } else {
      setProfile(null);
      setSyncError("");
      setCounts({
        cartCount: 0,
        wishlistCount: 0,
        unreadChatCount: 0,
        pendingSellerOrdersCount: 0,
        activeBuyerOrdersCount: 0,
      });
      prevBuyerOrderStatuses.current = null;
      prevPendingSellerCount.current = null;
    }
  }, [isLoaded, isSignedIn, userId, syncUser]);

  // Poll every 15 seconds so order confirmations alert promptly
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    refreshCounts();
    const timer = setInterval(refreshCounts, 15000);
    return () => clearInterval(timer);
  }, [isLoaded, isSignedIn, userId, refreshCounts]);

  return (
    <AppContext.Provider
      value={{
        request,
        profile,
        isSignedIn,
        isLoaded,
        notify,
        syncUser,
        cartCount: counts.cartCount,
        wishlistCount: counts.wishlistCount,
        unreadChatCount: counts.unreadChatCount,
        pendingSellerOrdersCount: counts.pendingSellerOrdersCount,
        activeBuyerOrdersCount: counts.activeBuyerOrdersCount,
        refreshCounts,
      }}
    >
      {syncError && isSignedIn && (
        <div className="error-banner" style={{ margin: 0, borderRadius: 0 }}>
          <span>Account synchronization failed: {syncError}</span>
          <button className="btn btn-small btn-outline" onClick={syncUser}>
            Retry
          </button>
        </div>
      )}

      {children}

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button
            onClick={() => setToast("")}
            aria-label="Dismiss notification"
          >
            <X size={18} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}