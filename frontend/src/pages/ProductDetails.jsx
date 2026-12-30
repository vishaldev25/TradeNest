import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Heart,
  MapPin,
  MessageCircle,
  ShoppingCart,
  Star,
  Tag,
} from "lucide-react";

import { API, dataOf, idOf, money, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  Empty,
  ErrorMessage,
  Loading,
  ProductImage,
} from "../components/common/UI.jsx";

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { request, isSignedIn, profile, notify, refreshCounts } = useApp();

  const { result, loading, error } = useQuery(API.product(id), true);
  const { result: revRes, reload: reloadReviews } = useQuery(
    API.productReviews(id),
    true
  );

  const [selectedImg, setSelectedImg] = useState(0);
  const [offerAmount, setOfferAmount] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // Review form state
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [orderIdInput, setOrderIdInput] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  if (loading) return <Loading label="Loading product..." />;
  if (error) return <ErrorMessage error={error} />;

  const product = dataOf(result);
  if (!product?._id) return <Empty text="Product not found." />;

  const reviews = rowsOf(revRes, "reviews");
  const images = product.images || [];
  const activeImage = images[selectedImg]?.url;
  const isOwner = idOf(product.sellerId) === idOf(profile);
  const isSold = product.stock === 0 || product.status === "sold";

  async function addToCart() {
    if (!isSignedIn) return notify("Please sign in first");
    setBusy(true);
    try {
      await request(API.cartItem(product._id), {
        method: "PUT",
        body: { quantity: 1 },
      });
      notify("Added to cart");
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveWishlist() {
    if (!isSignedIn) return notify("Please sign in first");
    try {
      await request(API.wishlistItem(product._id), { method: "PUT" });
      notify("Saved to wishlist");
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    }
  }

  async function startChat() {
    if (!isSignedIn) return notify("Please sign in first");
    setBusy(true);
    try {
      const res = await request(API.conversations, {
        method: "POST",
        body: { productId: product._id },
      });
      const conv = dataOf(res);
      navigate(`/chat?conversationId=${conv._id}`);
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendOffer(e) {
    e.preventDefault();
    if (!isSignedIn) return notify("Please sign in first");
    const amountPaise = Math.round(Number(offerAmount) * 100);
    if (!amountPaise || amountPaise <= 0) {
      return notify("Enter a valid offer amount");
    }
    setBusy(true);
    try {
      await request(API.offers, {
        method: "POST",
        body: {
          productId: product._id,
          amountPaise,
          ...(offerMessage.trim() ? { message: offerMessage.trim() } : {}),
        },
      });
      setOfferAmount("");
      setOfferMessage("");
      notify("Offer sent to seller!");
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(e) {
    e.preventDefault();
    if (!isSignedIn) return notify("Please sign in to submit a review");

    const trimmedOrderId = orderIdInput.trim();
    const trimmedTitle = reviewTitle.trim();
    const trimmedComment = reviewComment.trim();

    if (trimmedOrderId && !/^[a-fA-F0-9]{24}$/.test(trimmedOrderId)) {
      return notify("Order ID must be a valid 24-character ID.");
    }

    if (trimmedComment.length < 5) {
      return notify("Comment must be at least 5 characters.");
    }

    setReviewBusy(true);
    try {
      await request(API.reviews, {
        method: "POST",
        body: {
          ...(trimmedOrderId ? { orderId: trimmedOrderId } : {}),
          ...(trimmedTitle ? { title: trimmedTitle } : {}),
          reviewType: "product",
          productId: product._id,
          rating: Number(rating),
          comment: trimmedComment,
        },
      });
      setReviewTitle("");
      setReviewComment("");
      setOrderIdInput("");
      setRating(5);
      notify("Review submitted!");
      reloadReviews();
    } catch (err) {
      notify(err.message);
    } finally {
      setReviewBusy(false);
    }
  }

  return (
    <div>
      <Link to="/shop" className="text-link mb-4">
        ← Back to marketplace
      </Link>

      <div className="detail-grid mt-2">
        {/* Gallery */}
        <div className="relative">
          {activeImage ? (
            <img
              src={activeImage}
              alt={product.name}
              className={`detail-image ${isSold ? "opacity-60 grayscale-[30%]" : ""}`}
            />
          ) : (
            <ProductImage product={product} className="detail-image" />
          )}

          {isSold && (
            <div className="absolute top-4 left-4 bg-red-600 text-white text-xs font-extrabold tracking-widest uppercase px-3 py-1.5 rounded-full shadow">
              Sold Out
            </div>
          )}

          {images.length > 1 && (
            <div className="thumbnail-list">
              {images.map((img, i) => (
                <button
                  key={img.publicId || i}
                  className={selectedImg === i ? "selected" : ""}
                  onClick={() => setSelectedImg(i)}
                >
                  <img src={img.url} alt={`${product.name} ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info & Actions */}
        <div className="product-detail">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`tag-inline ${product.type}`}>
              {product.type === "used" ? "Pre-owned" : "Brand New"}
            </span>
            {product.condition && (
              <span className="status">{product.condition}</span>
            )}
            {isSold && (
              <span className="tag-inline bg-red-100 text-red-700 font-bold">
                SOLD
              </span>
            )}
          </div>

          <h1>{product.name}</h1>

          <div className="detail-price">{money(product.pricePaise)}</div>

          {product.location && (
            <p className="muted flex items-center gap-1">
              <MapPin size={15} /> {product.location}
            </p>
          )}

          <p>{product.description}</p>

          <div className="text-sm text-[#5d6c66]">
            <span>Category: {product.categoryId?.name || "General"}</span> ·{" "}
            <span>
              Availability:{" "}
              {isSold ? (
                <strong className="text-red-600">Sold out</strong>
              ) : (
                `${product.stock} in stock`
              )}
            </span>
            {product.brand && (
              <>
                {" "}
                · <span>Brand: {product.brand}</span>
              </>
            )}
          </div>

          {isSold && (
            <div className="error-banner" style={{ margin: 0 }}>
              This item has already been sold and is no longer available for
              purchase.
            </div>
          )}

          {!isOwner && (
            <div className="flex flex-wrap gap-3 mt-2">
              <button
                className="btn"
                disabled={busy || isSold}
                onClick={addToCart}
              >
                <ShoppingCart size={18} /> {isSold ? "Sold Out" : "Add to Cart"}
              </button>
              <button
                className="btn btn-outline"
                disabled={busy}
                onClick={startChat}
              >
                <MessageCircle size={18} /> Chat with Seller
              </button>
              <button className="btn btn-outline" onClick={saveWishlist}>
                <Heart size={18} /> Save
              </button>
            </div>
          )}

          {!isOwner && product.negotiable && !isSold && (
            <form onSubmit={sendOffer} className="panel mt-4">
              <h3 className="flex items-center gap-2">
                <Tag size={17} /> Make an Offer
              </h3>
              <div className="form-grid">
                <label>
                  Your offer (₹)
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={offerAmount}
                    onChange={(e) => setOfferAmount(e.target.value)}
                    placeholder="e.g. 1200"
                  />
                </label>
                <label>
                  Message (optional)
                  <input
                    value={offerMessage}
                    onChange={(e) => setOfferMessage(e.target.value)}
                    placeholder="Can pick up today"
                  />
                </label>
              </div>
              <button className="btn btn-small" disabled={busy}>
                Send Offer
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Reviews */}
      <section className="panel mt-10">
        <h2>Customer Reviews ({reviews.length})</h2>
        {reviews.length === 0 ? (
          <p className="muted">No reviews yet for this product.</p>
        ) : (
          reviews.map((rev) => (
            <div key={rev._id} className="review">
              <div className="stars">{"★".repeat(rev.rating)}</div>
              {rev.title && <strong>{rev.title}</strong>}
              <p className="muted">{rev.comment}</p>
            </div>
          ))
        )}

        {isSignedIn && !isOwner && (
          <form onSubmit={submitReview} className="review-form mt-4">
            <h3 className="flex items-center gap-2">
              <Star size={16} /> Write a Review
            </h3>
            <p className="muted text-xs">
              Order ID is optional. Add a 24-character Order ID from{" "}
              <strong>My Orders</strong> to mark it as a verified purchase.
            </p>
            <div className="form-grid">
              <label>
                Rating
                <select
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                >
                  <option value={5}>5 Stars — Excellent</option>
                  <option value={4}>4 Stars — Good</option>
                  <option value={3}>3 Stars — Average</option>
                  <option value={2}>2 Stars — Poor</option>
                  <option value={1}>1 Star — Very Poor</option>
                </select>
              </label>
              <label>
                Order ID (optional — for verified purchase)
                <input
                  value={orderIdInput}
                  onChange={(e) => setOrderIdInput(e.target.value)}
                  placeholder="Optional 24-character Order ID"
                />
              </label>
            </div>
            <label>
              Title (optional)
              <input
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Great quality and fast delivery"
              />
            </label>
            <label>
              Comment
              <textarea
                required
                minLength={5}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share your experience with this product..."
              />
            </label>
            <button className="btn btn-small self-start" disabled={reviewBusy}>
              {reviewBusy ? "Submitting..." : "Submit Review"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}