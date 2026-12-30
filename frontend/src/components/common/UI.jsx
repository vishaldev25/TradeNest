import { SignInButton } from "@clerk/react";
import { ImageIcon, RefreshCw, ShieldCheck } from "lucide-react";
import { useApp } from "../../context/AppContext.jsx";

export function Loading({ label = "Loading..." }) {
  return (
    <div className="empty">
      <RefreshCw className="animate-spin" size={26} />
      <span>{label}</span>
    </div>
  );
}

export function ErrorMessage({ error }) {
  return error ? <div className="error-banner">{error}</div> : null;
}

export function Empty({ text = "Nothing to display." }) {
  return <div className="empty">{text}</div>;
}

export function Heading({ title, subtitle, children }) {
  return (
    <div className="section-heading">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function ProductImage({ product, className = "" }) {
  return product?.images?.[0]?.url ? (
    <img
      src={product.images[0].url}
      alt={product.name || "Product"}
      loading="lazy"
      className={`product-image ${className}`}
    />
  ) : (
    <div className={`image-placeholder ${className}`}>
      <ImageIcon size={34} />
    </div>
  );
}

export function Protected({ children, admin = false }) {
  const { isLoaded, isSignedIn, profile } = useApp();

  if (!isLoaded) return <Loading />;

  if (!isSignedIn) {
    return (
      <div className="empty">
        <ShieldCheck size={42} />
        <h2>Sign in to continue</h2>
        <p className="muted">
          Access your cart, saved items, orders, messages, and seller tools.
        </p>
        <SignInButton mode="modal">
          <button className="btn">Sign in</button>
        </SignInButton>
      </div>
    );
  }

  if (admin && !profile?.roles?.includes("admin")) {
    return <Empty text="Admin access required." />;
  }

  return children;
}