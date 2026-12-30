import { Link } from "react-router-dom";
import { Package } from "lucide-react";

export function Footer() {
  return (
    <footer className="footer">
      <Link to="/" className="logo">
        <span className="logo-badge">
          <Package size={18} />
        </span>
        TradeNest
      </Link>

      <p className="muted" style={{ maxWidth: 460 }}>
        Making buying and selling simple, affordable, and sustainable by giving
        products a second life — alongside brand-new essentials.
      </p>

      <div className="flex flex-wrap gap-6 text-sm font-medium">
        <Link to="/shop">Marketplace</Link>
        <Link to="/shop?type=used">Pre-owned</Link>
        <Link to="/seller">Sell on TradeNest</Link>
        <Link to="/orders">My Orders</Link>
        <Link to="/account">My Account</Link>
      </div>

      <p className="muted text-xs">
        © {new Date().getFullYear()} TradeNest. All rights reserved.
      </p>
    </footer>
  );
}