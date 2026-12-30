import { Package, ShoppingBag, Star, Users } from "lucide-react";

import { API, dataOf, money } from "../api.js";
import { useQuery } from "../hooks/useQuery.js";
import {
  ErrorMessage,
  Heading,
  Loading,
} from "../components/common/UI.jsx";

export default function Admin() {
  const { result, loading, error } = useQuery(API.admin("dashboard"));

  if (loading) return <Loading label="Loading admin dashboard..." />;

  const stats = dataOf(result);

  return (
    <div>
      <Heading
        title="Admin Dashboard"
        subtitle="TradeNest platform overview"
      />
      <ErrorMessage error={error} />

      <div className="stats-grid">
        <div className="stat-card">
          <Users size={22} />
          <p>Total Users</p>
          <strong>{stats.users?.total || 0}</strong>
        </div>
        <div className="stat-card">
          <Package size={22} />
          <p>Active Listings</p>
          <strong>{stats.products?.active || 0}</strong>
        </div>
        <div className="stat-card">
          <ShoppingBag size={22} />
          <p>Total Orders</p>
          <strong>{stats.orders?.total || 0}</strong>
        </div>
        <div className="stat-card">
          <Star size={22} />
          <p>Delivered Value</p>
          <strong>{money(stats.financials?.deliveredValuePaise || 0)}</strong>
        </div>
      </div>
    </div>
  );
}