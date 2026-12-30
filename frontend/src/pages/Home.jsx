import { Link } from "react-router-dom";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  MessageCircle,
  Recycle,
  ShieldCheck,
  Store,
  Tag,
} from "lucide-react";

import { API, productQuery, rowsOf } from "../api.js";
import { useQuery } from "../hooks/useQuery.js";
import { ProductCard } from "../components/common/ProductCard.jsx";
import {
  Empty,
  ErrorMessage,
  Heading,
  Loading,
  ProductImage,
} from "../components/common/UI.jsx";

export default function Home() {
  const { result: catRes } = useQuery(API.categories, true);
  const {
    result: prodRes,
    loading,
    error,
  } = useQuery(productQuery({ sort: "latest", page: 1 }), true);

  const categories = rowsOf(catRes, "categories");
  const products = rowsOf(prodRes, "products");
  const featured = products[0];

  return (
    <div>
      {/* Hero */}
      <section className="hero">
        <div>
          <span className="eyebrow">
            <Recycle size={14} /> New & Pre-owned Marketplace
          </span>
          <h1>Buy smart. Sell fast. Give products a second life.</h1>
          <p>
            Snap a photo to list items you no longer need, or shop affordable
            brand-new and pre-loved finds directly from trusted sellers on
            TradeNest.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/shop" className="btn">
              Explore Marketplace <ArrowRight size={17} />
            </Link>
            <Link to="/seller" className="btn btn-outline">
              <Camera size={17} /> Start Selling
            </Link>
          </div>
        </div>

        <div className="hero-visual">
          {featured ? (
            <Link to={`/product/${featured._id}`} className="hero-product">
              <ProductImage product={featured} />
              <div>
                <span className={`tag-inline ${featured.type}`}>
                  {featured.type === "used" ? "Pre-owned" : "Brand New"}
                </span>
                <h3 className="mt-2">{featured.name}</h3>
                <p className="muted mt-1">{featured.location || "India"}</p>
              </div>
            </Link>
          ) : (
            <div className="hero-product p-8 text-center">
              <Store size={42} className="mx-auto text-[#0f5f47] mb-3" />
              <h3>Ready to trade?</h3>
              <p className="muted mt-1">
                List your first item in under a minute.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Benefits Strip */}
      <section className="benefits">
        <div>
          <Camera size={20} /> Snap & list in seconds
        </div>
        <div>
          <Tag size={20} /> Negotiable offers
        </div>
        <div>
          <MessageCircle size={20} /> Direct buyer–seller chat
        </div>
        <div>
          <ShieldCheck size={20} /> Verified COD orders
        </div>
      </section>

      {/* Categories */}
      <section>
        <Heading
          title="Browse by category"
          subtitle="Find exactly what you need across new and used listings"
        >
          <Link to="/shop" className="text-link">
            View all <ArrowRight size={15} />
          </Link>
        </Heading>

        {categories.length === 0 ? (
          <Empty text="Categories will appear once seeded." />
        ) : (
          <div className="category-grid">
            {categories.slice(0, 12).map((cat) => (
              <Link
                key={cat._id}
                to={`/shop?categoryId=${cat._id}`}
                className="category-card"
              >
                <Tag size={22} className="text-[#0f5f47]" />
                <span>{cat.name}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Latest Listings */}
      <section>
        <Heading
          title="Latest listings"
          subtitle="Fresh arrivals added by our community"
        >
          <Link to="/shop" className="text-link">
            Shop all <ArrowRight size={15} />
          </Link>
        </Heading>

        <ErrorMessage error={error} />
        {loading ? (
          <Loading label="Loading marketplace..." />
        ) : products.length === 0 ? (
          <Empty text="No listings yet. Be the first to sell on TradeNest!" />
        ) : (
          <div className="product-grid">
            {products.slice(0, 8).map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Seller CTA Banner */}
      <section className="seller-banner">
        <div>
          <span className="inline-flex items-center gap-1 text-xs uppercase tracking-wider font-bold text-[#cfe3d8] mb-2">
            <CheckCircle2 size={14} /> Free to list
          </span>
          <h2>Turn unused items into cash today</h2>
          <p>
            Upload clear photos, set your price, chat with buyers, and manage
            orders from one clean dashboard.
          </p>
        </div>
        <Link to="/seller" className="btn">
          Sell on TradeNest <ArrowRight size={17} />
        </Link>
      </section>
    </div>
  );
}