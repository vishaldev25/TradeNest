import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { SignInButton, UserButton } from "@clerk/react";
import {
  ArrowRight,
  Heart,
  Menu,
  MessageCircle,
  Package,
  Search,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";

import { useApp } from "../../context/AppContext.jsx";

function BubbleBadge({ count, bg = "#0f5f47" }) {
  const num = Number(count || 0);
  if (num <= 0) return null;

  return (
    <span
      style={{
        position: "absolute",
        top: "-6px",
        right: "-8px",
        minWidth: "18px",
        height: "18px",
        padding: "0 5px",
        borderRadius: "9999px",
        backgroundColor: bg,
        color: "#ffffff",
        fontSize: "11px",
        fontWeight: 700,
        lineHeight: "18px",
        textAlign: "center",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 0 0 2px #ffffff",
        pointerEvents: "none",
      }}
    >
      {num > 99 ? "99+" : num}
    </span>
  );
}

function InlineBadge({ count, bg = "#ea580c" }) {
  const num = Number(count || 0);
  if (num <= 0) return null;

  return (
    <span
      style={{
        marginLeft: "6px",
        minWidth: "18px",
        height: "18px",
        padding: "0 5px",
        borderRadius: "9999px",
        backgroundColor: bg,
        color: "#ffffff",
        fontSize: "11px",
        fontWeight: 700,
        lineHeight: "18px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {num > 99 ? "99+" : num}
    </span>
  );
}

export function Navbar() {
  const {
    isSignedIn,
    profile,
    cartCount = 0,
    wishlistCount = 0,
    unreadChatCount = 0,
    pendingSellerOrdersCount = 0,
    activeBuyerOrdersCount = 0,
  } = useApp();
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  function handleSearch(e) {
    e.preventDefault();
    navigate(`/shop?search=${encodeURIComponent(search.trim())}`);
    setMobile(false);
  }

  const iconWrapperStyle = {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  };

  return (
    <header className="header">
      <div className="nav-container">
        <Link to="/" className="logo">
          <span className="logo-badge">
            <Package size={20} />
          </span>
          TradeNest
        </Link>

        <form onSubmit={handleSearch} className="search-bar">
          <Search size={18} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search new & pre-owned products..."
            aria-label="Search products"
          />
          <button
            type="submit"
            className="search-submit"
            aria-label="Submit search"
          >
            <ArrowRight size={15} />
          </button>
        </form>

        <div className="nav-actions">
          <Link to="/wishlist" className="nav-icon-link" title="Wishlist">
            <span style={iconWrapperStyle}>
              <Heart size={20} />
              <BubbleBadge count={wishlistCount} bg="#e11d48" />
            </span>
          </Link>

          <Link to="/cart" className="nav-icon-link" title="Cart">
            <span style={iconWrapperStyle}>
              <ShoppingCart size={20} />
              <BubbleBadge count={cartCount} bg="#ea580c" />
            </span>
          </Link>

          <Link to="/chat" className="nav-icon-link" title="Messages">
            <span style={iconWrapperStyle}>
              <MessageCircle size={20} />
              <BubbleBadge count={unreadChatCount} bg="#0f5f47" />
            </span>
          </Link>

          {isSignedIn ? (
            <UserButton />
          ) : (
            <SignInButton mode="modal">
              <button className="btn btn-small">Sign in</button>
            </SignInButton>
          )}

          <button
            className="mobile-toggle"
            onClick={() => setMobile(!mobile)}
            aria-label="Toggle navigation"
          >
            {mobile ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      <nav
        className={`nav-links ${mobile ? "nav-open" : ""}`}
        onClick={() => setMobile(false)}
      >
        <NavLink to="/" end>
          Home
        </NavLink>
        <NavLink to="/shop">All Products</NavLink>
        <Link to="/shop?type=new">Brand New</Link>
        <Link to="/shop?type=used">Pre-owned</Link>
        <NavLink to="/offers">Offers</NavLink>
        <NavLink to="/orders" className="inline-flex items-center">
          My Orders
          <InlineBadge count={activeBuyerOrdersCount} bg="#0f5f47" />
        </NavLink>
        <NavLink to="/account">Account</NavLink>
        <NavLink to="/seller" className="nav-sell-pill inline-flex items-center">
          <Store size={15} />
          Sell on TradeNest
          <InlineBadge count={pendingSellerOrdersCount} bg="#ea580c" />
        </NavLink>
        {profile?.roles?.includes("admin") && (
          <NavLink to="/admin">Admin</NavLink>
        )}
      </nav>
    </header>
  );
}