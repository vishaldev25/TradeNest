import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  PackagePlus,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import {
  API,
  dataOf,
  idOf,
  money,
  rowsOf,
  uploadProductImage,
} from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  Empty,
  ErrorMessage,
  Heading,
  Loading,
  ProductImage,
} from "../components/common/UI.jsx";

const initialForm = {
  name: "",
  description: "",
  categoryId: "",
  type: "used",
  condition: "good",
  price: "",
  stock: "1",
  location: "",
  brand: "",
  negotiable: true,
};

export default function SellerDashboard() {
  const { request, profile, notify, syncUser } = useApp();
  const isSeller =
    profile?.roles?.includes("seller") || profile?.roles?.includes("admin");

  const { result: catRes } = useQuery(API.categories, true);
  const {
    result: prodRes,
    loading,
    error,
    reload,
  } = useQuery(isSeller ? API.myProducts : null);

  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("active");

  const categories = rowsOf(catRes, "categories");
  const allProducts = rowsOf(prodRes, "products");
  const visibleProducts = allProducts.filter((p) => p.status === tab);

  async function becomeSeller() {
    setBusy(true);
    try {
      await request(API.becomeSeller, { method: "POST" });
      await syncUser();
      notify("Seller account activated!");
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(product) {
    setEditingId(product._id);
    setForm({
      name: product.name || "",
      description: product.description || "",
      categoryId: idOf(product.categoryId),
      type: product.type || "used",
      condition: product.condition || "good",
      price: String((product.pricePaise || 0) / 100),
      stock: String(product.stock ?? 1),
      location: product.location || "",
      brand: product.brand || "",
      negotiable: Boolean(product.negotiable),
    });
    setImageFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(initialForm);
    setImageFile(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      let productId = editingId;

      if (editingId) {
        const updatePayload = {
          name: form.name.trim(),
          description: form.description.trim(),
          categoryId: form.categoryId,
          pricePaise: Math.round(Number(form.price) * 100),
          ...(form.brand.trim() ? { brand: form.brand.trim() } : {}),
        };

        await request(API.product(editingId), {
          method: "PATCH",
          body: updatePayload,
        });
        notify("Listing updated successfully!");
      } else {
        const createPayload = {
          name: form.name.trim(),
          description: form.description.trim(),
          categoryId: form.categoryId,
          type: form.type,
          condition: form.type === "new" ? "new" : form.condition,
          pricePaise: Math.round(Number(form.price) * 100),
          stock: form.type === "used" ? 1 : Number(form.stock || 1),
          location: form.location.trim(),
          ...(form.brand.trim() ? { brand: form.brand.trim() } : {}),
          negotiable: form.type === "used" ? form.negotiable : false,
        };

        const res = await request(API.products, {
          method: "POST",
          body: createPayload,
        });
        const product = dataOf(res);
        productId = product._id;
        notify("Listing published successfully!");
      }

      if (imageFile && productId) {
        await uploadProductImage(request, productId, imageFile);
      }

      setEditingId(null);
      setForm(initialForm);
      setImageFile(null);
      reload();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function archiveListing(product) {
    try {
      const res = await request(API.archiveProduct(product._id), {
        method: "PATCH",
      });
      if (editingId === product._id) cancelEdit();
      notify(res.message || "Listing archived");
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  async function unarchiveListing(product) {
    try {
      const res = await request(API.unarchiveProduct(product._id), {
        method: "PATCH",
      });
      notify(res.message || "Listing restored to active");
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  async function deleteListing(product) {
    const confirmed = window.confirm(
      `Permanently delete "${product.name}"? If it has past orders, it will be archived instead.`
    );
    if (!confirmed) return;

    try {
      const res = await request(API.product(product._id), {
        method: "DELETE",
      });
      if (editingId === product._id) cancelEdit();
      notify(res.message || "Listing removed");
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  if (!isSeller) {
    return (
      <div className="empty">
        <PackagePlus size={44} />
        <h2>Become a Seller on TradeNest</h2>
        <p className="muted">
          Activate your free seller profile to snap photos, list new or used
          items, and receive orders.
        </p>
        <button className="btn" disabled={busy} onClick={becomeSeller}>
          {busy ? "Activating..." : "Activate Seller Account"}
        </button>
      </div>
    );
  }

  return (
    <div>
      <Heading
        title="Seller Dashboard"
        subtitle="Create, edit, archive, restore, or delete your TradeNest listings"
      >
        <Link to="/seller/orders" className="btn btn-outline btn-small">
          View Seller Orders
        </Link>
      </Heading>

      <div className="two-columns">
        {/* Create / Edit Form */}
        <form onSubmit={handleSubmit} className="panel">
          <div className="flex items-center justify-between gap-2">
            <h2>{editingId ? "Edit Listing" : "Create New Listing"}</h2>
            {editingId && (
              <button
                type="button"
                className="btn btn-small btn-outline"
                onClick={cancelEdit}
              >
                <X size={15} /> Cancel Edit
              </button>
            )}
          </div>

          <label>
            Product title
            <input
              required
              minLength={3}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Sony WH-1000XM4 Headphones"
            />
          </label>

          <label>
            Description (at least 10 characters)
            <textarea
              required
              minLength={10}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Describe condition, accessories, age, or reason for selling..."
            />
          </label>

          <div className="form-grid">
            <label>
              Category
              <select
                required
                value={form.categoryId}
                onChange={(e) =>
                  setForm({ ...form, categoryId: e.target.value })
                }
              >
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Price (₹)
              <input
                type="number"
                required
                min="1"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="2500"
              />
            </label>
          </div>

          {!editingId && (
            <>
              <div className="form-grid">
                <label>
                  Listing type
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    <option value="used">Pre-owned (Used)</option>
                    <option value="new">Brand New</option>
                  </select>
                </label>

                {form.type === "used" ? (
                  <label>
                    Condition
                    <select
                      value={form.condition}
                      onChange={(e) =>
                        setForm({ ...form, condition: e.target.value })
                      }
                    >
                      <option value="like-new">Like New</option>
                      <option value="good">Good</option>
                      <option value="fair">Fair</option>
                    </select>
                  </label>
                ) : (
                  <label>
                    Stock quantity
                    <input
                      type="number"
                      min="1"
                      required
                      value={form.stock}
                      onChange={(e) =>
                        setForm({ ...form, stock: e.target.value })
                      }
                    />
                  </label>
                )}
              </div>

              <label>
                Location
                <input
                  required
                  value={form.location}
                  onChange={(e) =>
                    setForm({ ...form, location: e.target.value })
                  }
                  placeholder="Bengaluru, Karnataka"
                />
              </label>

              {form.type === "used" && (
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={form.negotiable}
                    onChange={(e) =>
                      setForm({ ...form, negotiable: e.target.checked })
                    }
                  />
                  Allow buyers to negotiate price
                </label>
              )}
            </>
          )}

          <label>
            Brand (optional)
            <input
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })}
              placeholder="Sony"
            />
          </label>

          <label>
            {editingId
              ? "Add another photo (optional, max 5 MB)"
              : "Product photo (JPEG, PNG, or WEBP, max 5 MB)"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            />
          </label>

          <button className="btn" disabled={busy}>
            <Upload size={17} />{" "}
            {busy
              ? editingId
                ? "Saving changes..."
                : "Publishing..."
              : editingId
                ? "Save Changes"
                : "Publish Listing"}
          </button>
        </form>

        {/* My Listings */}
        <div className="panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>My Listings</h2>
            <div className="flex gap-2">
              <button
                type="button"
                className={`btn btn-small ${tab === "active" ? "" : "btn-outline"}`}
                onClick={() => setTab("active")}
              >
                Active ({allProducts.filter((p) => p.status === "active").length})
              </button>
              <button
                type="button"
                className={`btn btn-small ${tab === "archived" ? "" : "btn-outline"}`}
                onClick={() => setTab("archived")}
              >
                Archived (
                {allProducts.filter((p) => p.status === "archived").length})
              </button>
            </div>
          </div>

          <p className="muted text-xs">
            <strong>Archive</strong> temporarily hides a listing so you can
            restore it later. <strong>Delete</strong> permanently removes it (or
            archives it if past orders exist).
          </p>

          <ErrorMessage error={error} />
          {loading ? (
            <Loading />
          ) : visibleProducts.length === 0 ? (
            <Empty
              text={
                tab === "active"
                  ? "No active listings yet."
                  : "No archived listings."
              }
            />
          ) : (
            visibleProducts.map((p) => (
              <div key={p._id} className="cart-row">
                <ProductImage product={p} />
                <div className="flex-1 min-w-0">
                  <Link to={`/product/${p._id}`} className="product-name">
                    {p.name}
                  </Link>
                  <p className="muted">
                    {money(p.pricePaise)} · Stock: {p.stock} · {p.status}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.status === "active" ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-small btn-outline"
                        onClick={() => startEdit(p)}
                        title="Edit listing"
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-small btn-outline"
                        onClick={() => archiveListing(p)}
                        title="Archive listing"
                      >
                        <Archive size={14} /> Archive
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-small btn-outline"
                      onClick={() => unarchiveListing(p)}
                      title="Unarchive listing"
                    >
                      <ArchiveRestore size={14} /> Unarchive
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-small btn-danger"
                    onClick={() => deleteListing(p)}
                    title="Delete listing"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}