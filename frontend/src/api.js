const rawBaseUrl = (import.meta.env.VITE_API_URL || "")
  .trim()
  .replace(/\/+$/, "");

// Always use relative /api/... on Vercel or any non-localhost domain
const isLocalHost =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1");

const BASE_URL = isLocalHost
  ? rawBaseUrl || "http://localhost:5000"
  : "";

// TradeNest backend endpoints (matched 1:1 with backend routes)
export const API = {
  sync: "/users/sync",
  me: "/users/me",
  becomeSeller: "/users/become-seller",

  products: "/products",
  product: (id) => `/products/${id}`,
  myProducts: "/products/my-products",
  restock: (id) => `/products/${id}/restock`,
  archiveProduct: (id) => `/products/${id}/archive`,
  unarchiveProduct: (id) => `/products/${id}/unarchive`,

  categories: "/categories",

  uploadSignature: (id) => `/uploads/${id}/signature`,
  uploadImages: (id) => `/uploads/${id}/images`,
  uploadImage: (id, publicId) => `/uploads/${id}/images/${publicId}`,

  cart: "/cart",
  cartItem: (productId) => `/cart/items/${productId}`,

  wishlist: "/wishlist",
  wishlistItem: (productId) => `/wishlist/items/${productId}`,

  addresses: "/addresses",
  address: (id) => `/addresses/${id}`,
  defaultAddress: (id) => `/addresses/${id}/default`,

  orders: "/orders",
  myOrders: "/orders/my-orders",
  sellerOrders: "/orders/seller-orders",
  order: (id) => `/orders/${id}`,
  cancelOrder: (id) => `/orders/${id}/cancel`,
  orderStatus: (id) => `/orders/${id}/status`,

  offers: "/offers",
  offerAction: (id, action) => `/offers/${id}/${action}`,

  conversations: "/chat/conversations",
  messages: (id) => `/chat/conversations/${id}/messages`,
  markRead: (id) => `/chat/conversations/${id}/read`,
  chatAuthorize: "/chat/authorize",

  reviews: "/reviews",
  myReviews: "/reviews/me",
  productReviews: (id) => `/reviews/products/${id}`,
  sellerReviews: (id) => `/reviews/sellers/${id}`,
  review: (id) => `/reviews/${id}`,

  admin: (resource) => `/admin/${resource}`,
};

// HTTP request wrapper
export async function apiRequest(
  path,
  { method = "GET", body, token, signal } = {}
) {
  const headers = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      credentials: "omit",
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw error;
    }

    throw new Error(
      "Unable to connect to TradeNest API. Check your backend and VITE_API_URL."
    );
  }

  const text = await response.text();
  let result;

  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid API response (${response.status})`);
  }

  if (!response.ok || result.success === false) {
    const error = new Error(
      result.message || `Request failed (${response.status})`
    );
    error.status = response.status;
    throw error;
  }

  return result;
}

// Response helpers
export function dataOf(response) {
  return response?.data ?? response ?? {};
}

export function rowsOf(response, key) {
  const data = dataOf(response);

  if (Array.isArray(data)) {
    return data;
  }

  const collections = [
    data?.[key],
    data?.items,
    data?.results,
    response?.[key],
  ];

  return collections.find(Array.isArray) || [];
}

export const idOf = (value) =>
  typeof value === "string" ? value : value?._id || value?.id || "";

export const money = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(paise || 0) / 100);

// Product query builder
export const productQuery = ({ search, type, categoryId, sort, page = 1 }) => {
  const params = new URLSearchParams({
    page: String(page),
    limit: "12",
  });

  if (search) params.set("search", search);
  if (type) params.set("type", type);
  if (categoryId) params.set("categoryId", categoryId);
  if (sort) params.set("sort", sort);

  return `${API.products}?${params}`;
};

// Validate image before upload
export function validateImage(file) {
  if (!file) {
    throw new Error("Select a product photograph");
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!allowedTypes.includes(file.type)) {
    throw new Error("Only JPEG, PNG, and WEBP images are allowed");
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Maximum image size is 5 MB");
  }
}

// Signed Cloudinary direct upload
export async function uploadProductImage(request, productId, file) {
  validateImage(file);

  if (!/^[a-fA-F0-9]{24}$/.test(productId)) {
    throw new Error("Invalid product ID");
  }

  const signed = dataOf(
    await request(API.uploadSignature(productId), {
      method: "POST",
    })
  );

  if (!signed.uploadUrl || !signed.apiKey || !signed.signature || !signed.params) {
    throw new Error("Invalid Cloudinary signature response");
  }

  const uploadUrl = new URL(signed.uploadUrl);

  if (
    uploadUrl.protocol !== "https:" ||
    uploadUrl.hostname !== "api.cloudinary.com"
  ) {
    throw new Error("Invalid image upload URL");
  }

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signed.apiKey);
  form.append("signature", signed.signature);

  Object.entries(signed.params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      form.append(key, String(value));
    }
  });

  const response = await fetch(uploadUrl.toString(), {
    method: "POST",
    body: form,
  });

  const uploaded = await response.json();

  if (!response.ok) {
    throw new Error(uploaded.error?.message || "Image upload failed");
  }

  if (!uploaded.public_id) {
    throw new Error("Cloudinary did not return a public ID");
  }

  await request(API.uploadImages(productId), {
    method: "POST",
    body: { publicId: uploaded.public_id },
  });

  return {
    publicId: uploaded.public_id,
    url: uploaded.secure_url,
  };
}