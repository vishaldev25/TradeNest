import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  ExternalLink,
  ImagePlus,
  PackagePlus,
  Pencil,
  PlusCircle,
  RotateCcw,
  Trash2,
  Upload,
  User,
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

const MAX_IMAGES = 6;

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

const isSoldItem = (p) => p.status === "sold" || p.stock === 0;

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
  const { result: orderRes, reload: reloadOrders } = useQuery(
    isSeller ? API.sellerOrders : null
  );

  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [imageFiles, setImageFiles] = useState([]);
  const [uploadStatus, setUploadStatus] = useState("");
  const [busy, setBusy] = useState(false);

  // Full-width sub-navbar tab: "active" | "sold" | "archived" | "create"
  const [tab, setTab] = useState("active");

  // Generate local preview URLs for newly selected files and clean them up
  const previews = useMemo(
    () =>
      imageFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [imageFiles]
  );

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  const categories = rowsOf(catRes, "categories");
  const allProducts = rowsOf(prodRes, "products");
  const sellerOrders = rowsOf(orderRes, "orders");

  // Map each productId to its most recent non-cancelled order
  const saleInfoByProduct = useMemo(() => {
    const map = {};
    for (const order of sellerOrders) {
      if (order.status === "cancelled") continue;
      const buyerName = order.buyerId?.firstName
        ? `${order.buyerId.firstName} ${order.buyerId.lastName || ""}`.trim()
        : order.shippingAddress?.fullName || "Buyer";
      const buyerCity = order.shippingAddress?.city || "";

      for (const item of order.items || []) {
        const pid = idOf(item.productId) || idOf(item.product);
        if (!pid) continue;
        if (!map[pid]) {
          map[pid] = {
            orderId: order._id,
            orderStatus: order.status,
            soldPricePaise:
              item.unitPricePaise ??
              item.pricePaise ??
              order.totalPaise ??
              0,
            quantity: item.quantity || 1,
            buyerName,
            buyerCity,
            soldAt: order.createdAt,
          };
        }
      }
    }
    return map;
  }, [sellerOrders]);

  const activeProducts = allProducts.filter(
    (p) => p.status === "active" && !isSoldItem(p)
  );
  const soldProducts = allProducts.filter(
    (p) => isSoldItem(p) && p.status !== "archived"
  );
  const archivedProducts = allProducts.filter((p) => p.status === "archived");

  const totalRevenuePaise = sellerOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.totalPaise || 0), 0);

  const visibleProducts =
    tab === "active"
      ? activeProducts
      : tab === "sold"
        ? soldProducts
        : archivedProducts;

  const editingProduct = editingId
    ? allProducts.find((p) => p._id === editingId)
    : null;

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

  function handleImageSelect(e) {
    const selected = Array.from(e.target.files || []);
    if (!selected.length) return;

    const existingCount = editingProduct?.images?.length || 0;
    const remainingSlots = Math.max(
      0,
      MAX_IMAGES - existingCount - imageFiles.length
    );

    if (remainingSlots <= 0) {
      notify(`You can upload up to ${MAX_IMAGES} images per product.`);
      e.target.value = "";
      return;
    }

    const toAdd = selected.slice(0, remainingSlots);
    if (selected.length > remainingSlots) {
      notify(`Only the first ${remainingSlots} photo(s) were added (max ${MAX_IMAGES}).`);
    }

    setImageFiles((prev) => [...prev, ...toAdd]);
    e.target.value = "";
  }

  function removeSelectedImage(index) {
    setImageFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function openCreate() {
    setEditingId(null);
    setForm(initialForm);
    setImageFiles([]);
    setUploadStatus("");
    setTab("create");
    window.scrollTo({ top: 0, behavior: "smooth" });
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
    setImageFiles([]);
    setUploadStatus("");
    setTab("create");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startRelist(product) {
    setEditingId(null);
    setForm({
      name: product.name || "",
      description: product.description || "",
      categoryId: idOf(product.categoryId),
      type: product.type || "used",
      condition: product.condition || "good",
      price: String((product.pricePaise || 0) / 100),
      stock:
        product.type === "used" ? "1" : String(Math.max(1, product.stock || 1)),
      location: product.location || "",
      brand: product.brand || "",
      negotiable: Boolean(product.negotiable),
    });
    setImageFiles([]);
    setUploadStatus("");
    setTab("create");
    notify("Form pre-filled! Add photos and click Publish Listing.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(initialForm);
    setImageFiles([]);
    setUploadStatus("");
    setTab("active");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setUploadStatus("");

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
      }

      // Upload all selected images sequentially so order is preserved
      if (imageFiles.length > 0 && productId) {
        for (let i = 0; i < imageFiles.length; i++) {
          setUploadStatus(
            `Uploading photo ${i + 1} of ${imageFiles.length}...`
          );
          await uploadProductImage(request, productId, imageFiles[i]);
        }
      }

      notify(
        editingId
          ? `Listing updated${imageFiles.length ? ` with ${imageFiles.length} new photo(s)` : ""}!`
          : `Listing published${imageFiles.length ? ` with ${imageFiles.length} photo(s)` : ""}!`
      );

      setEditingId(null);
      setForm(initialForm);
      setImageFiles([]);
      setUploadStatus("");
      setTab("active");
      reload();
      reloadOrders();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
      setUploadStatus("");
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
    <div className="space-y-6">
      <Heading
        title="Seller Dashboard"
        subtitle="Manage your listings, track sold prices & buyers, and relist items"
      >
        <Link to="/seller/orders" className="btn btn-outline btn-small">
          View Seller Orders
        </Link>
      </Heading>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Active Listings</p>
          <strong className="text-xl">{activeProducts.length}</strong>
        </div>
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Sold Items</p>
          <strong className="text-xl">{soldProducts.length}</strong>
        </div>
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Archived</p>
          <strong className="text-xl">{archivedProducts.length}</strong>
        </div>
        <div className="panel" style={{ padding: "14px 18px" }}>
          <p className="muted text-xs">Total Sales</p>
          <strong className="text-xl text-[#0f5f47]">
            {money(totalRevenuePaise)}
          </strong>
        </div>
      </div>

      {/* Dedicated Seller Sub-Navbar */}
      <nav className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        <button
          type="button"
          className={`btn btn-small ${tab === "active" ? "" : "btn-outline"}`}
          onClick={() => setTab("active")}
        >
          Active ({activeProducts.length})
        </button>
        <button
          type="button"
          className={`btn btn-small ${tab === "sold" ? "" : "btn-outline"}`}
          onClick={() => setTab("sold")}
        >
          Sold ({soldProducts.length})
        </button>
        <button
          type="button"
          className={`btn btn-small ${tab === "archived" ? "" : "btn-outline"}`}
          onClick={() => setTab("archived")}
        >
          Archived ({archivedProducts.length})
        </button>
        <button
          type="button"
          className={`btn btn-small ml-auto ${
            tab === "create" ? "" : "btn-outline"
          }`}
          onClick={openCreate}
        >
          <PlusCircle size={15} />{" "}
          {editingId ? "Editing Listing" : "New Listing"}
        </button>
      </nav>

      {/* Full-Width Create / Edit Form Tab */}
      {tab === "create" ? (
        <form onSubmit={handleSubmit} className="panel max-w-2xl">
          <div className="flex items-center justify-between gap-2">
            <h2>{editingId ? "Edit Listing" : "Create New Listing"}</h2>
            <button
              type="button"
              className="btn btn-small btn-outline"
              onClick={cancelEdit}
            >
              <X size={15} /> Cancel
            </button>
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

          {/* Existing photos when editing */}
          {editingProduct?.images?.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">
                Current photos ({editingProduct.images.length}/{MAX_IMAGES})
              </p>
              <div className="flex flex-wrap gap-2">
                {editingProduct.images.map((img, i) => (
                  <img
                    key={img.publicId || i}
                    src={img.url}
                    alt={`Existing ${i + 1}`}
                    className="w-20 h-20 object-cover rounded-lg border border-gray-200"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Multiple Image Upload */}
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <ImagePlus size={16} />
              Product photos — select multiple angles (JPEG, PNG, WEBP · max{" "}
              {MAX_IMAGES} total, 5 MB each)
            </label>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageSelect}
            />

            {previews.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {previews.map((item, idx) => (
                  <div
                    key={item.url}
                    className="relative w-20 h-20 rounded-lg overflow-hidden border border-gray-200 bg-gray-50"
                  >
                    <img
                      src={item.url}
                      alt={`Preview ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeSelectedImage(idx)}
                      aria-label="Remove photo"
                      style={{
                        position: "absolute",
                        top: "2px",
                        right: "2px",
                        width: "20px",
                        height: "20px",
                        borderRadius: "9999px",
                        background: "rgba(0,0,0,0.7)",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: "none",
                        cursor: "pointer",
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button className="btn" disabled={busy}>
            <Upload size={17} />{" "}
            {busy
              ? uploadStatus ||
                (editingId ? "Saving changes..." : "Publishing...")
              : editingId
                ? "Save Changes"
                : "Publish Listing"}
          </button>
        </form>
      ) : (
        /* Full-Width Listings View */
        <div className="space-y-4">
          <ErrorMessage error={error} />

          {loading ? (
            <Loading />
          ) : visibleProducts.length === 0 ? (
            <Empty
              text={
                tab === "active"
                  ? "No active listings yet. Click 'New Listing' to get started."
                  : tab === "sold"
                    ? "No sold items yet."
                    : "No archived listings."
              }
            />
          ) : (
            visibleProducts.map((p) => {
              const sold = isSoldItem(p);
              const sale = saleInfoByProduct[p._id];
              const wasNegotiated =
                sale &&
                sale.soldPricePaise > 0 &&
                sale.soldPricePaise !== p.pricePaise;

              return (
                <article
                  key={p._id}
                  className="panel flex flex-col gap-4 overflow-hidden"
                  style={{ padding: "16px" }}
                >
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    <Link
                      to={`/product/${p._id}`}
                      className="w-24 h-24 shrink-0 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 block relative"
                      title="Open product page"
                    >
                      <ProductImage
                        product={p}
                        className="w-full h-full object-cover block"
                      />
                      {p.images?.length > 1 && (
                        <span
                          style={{
                            position: "absolute",
                            bottom: "4px",
                            right: "4px",
                            background: "rgba(0,0,0,0.65)",
                            color: "#fff",
                            fontSize: "10px",
                            fontWeight: 700,
                            padding: "1px 5px",
                            borderRadius: "6px",
                          }}
                        >
                          {p.images.length} photos
                        </span>
                      )}
                    </Link>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          to={`/product/${p._id}`}
                          className="font-semibold text-base text-gray-900 hover:underline flex items-center gap-1"
                        >
                          {p.name}
                          <ExternalLink size={14} className="opacity-60" />
                        </Link>
                        {sold && (
                          <span
                            className="tag-inline"
                            style={{ background: "#fee2e2", color: "#b91c1c" }}
                          >
                            SOLD
                          </span>
                        )}
                      </div>

                      <p className="muted text-sm">
                        Listed: <strong>{money(p.pricePaise)}</strong> · Stock:{" "}
                        {p.stock}
                        {p.negotiable ? " · Negotiable" : ""}
                      </p>

                      {sold && sale && (
                        <div className="mt-2 p-2.5 rounded-lg bg-[#f3f8f6] border border-[#d6ebe3] text-sm flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span>
                            Sold for:{" "}
                            <strong className="text-[#0f5f47]">
                              {money(sale.soldPricePaise)}
                            </strong>
                            {wasNegotiated && (
                              <span className="ml-1.5 text-amber-700 text-xs font-medium">
                                (Negotiated from {money(p.pricePaise)})
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-1">
                            <User size={13} /> Buyer:{" "}
                            <strong>{sale.buyerName}</strong>
                            {sale.buyerCity ? ` (${sale.buyerCity})` : ""}
                          </span>
                          <span className="muted text-xs">
                            Order: <strong>{sale.orderStatus}</strong>
                            {sale.soldAt
                              ? ` · ${new Date(sale.soldAt).toLocaleDateString()}`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clean Bottom Action Bar */}
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100">
                    <Link
                      to={`/product/${p._id}`}
                      className="btn btn-small btn-outline"
                    >
                      <ExternalLink size={14} /> View Page
                    </Link>

                    {tab === "active" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-small btn-outline"
                          onClick={() => startEdit(p)}
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-small btn-outline"
                          onClick={() => archiveListing(p)}
                        >
                          <Archive size={14} /> Archive
                        </button>
                      </>
                    )}

                    {tab === "sold" && (
                      <>
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => startRelist(p)}
                        >
                          <RotateCcw size={14} /> Relist / Open Again
                        </button>
                        <Link
                          to="/seller/orders"
                          className="btn btn-small btn-outline"
                        >
                          View Order
                        </Link>
                      </>
                    )}

                    {tab === "archived" && (
                      <button
                        type="button"
                        className="btn btn-small btn-outline"
                        onClick={() => unarchiveListing(p)}
                      >
                        <ArchiveRestore size={14} /> Unarchive
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-small btn-danger ml-auto"
                      onClick={() => deleteListing(p)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}