// src/services/api.ts
type Json = Record<string, any> | any[] | string | number | boolean | null;

type FetchOptions = RequestInit & {
  auth?: boolean;          // future use if you want to force token
  formData?: boolean;      // when sending FormData (don't set Content-Type)
};

const env = (import.meta as any)?.env ?? {};
const API_BASE: string =
  (env.VITE_API_BASE as string) ||
  (env.VITE_API_URL as string) ||
  "/api"; // relative to same domain through nginx

// normalize base (no trailing slash)
const BASE = API_BASE.replace(/\/+$/, "");

function joinUrl(base: string, path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith("/") ? "" : "/"}${path}`;
}

function buildQuery(params?: Record<string, any>) {
  if (!params) return "";
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((vv) => q.append(k, String(vv)));
    else q.append(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : "";
}

class ApiClient {
  private token: string | null = null;

  constructor() {
    try {
      this.token = localStorage.getItem("auth_token");
    } catch {}
  }

  setToken(token: string) {
    this.token = token;
    try {
      localStorage.setItem("auth_token", token);
    } catch {}
  }

  getToken() {
    return this.token;
  }

  clearToken() {
    this.token = null;
    try {
      localStorage.removeItem("auth_token");
    } catch {}
  }

  private makeHeaders(extra?: HeadersInit, formData?: boolean): HeadersInit {
    const base: Record<string, string> = {};
    // Only set JSON content-type when NOT sending FormData
    if (!formData) base["Content-Type"] = "application/json";
    if (this.token) base["Authorization"] = `Bearer ${this.token}`;
    return { ...base, ...(extra || {}) };
  }

  private async parseResponse(res: Response) {
    const ct = res.headers.get("content-type") || "";
    if (res.status === 204) return null;
    if (ct.includes("application/json")) {
      try {
        return await res.json();
      } catch {
        return null;
      }
    }
    // text fallback
    try {
      return await res.text();
    } catch {
      return null;
    }
  }

  private async request<T = any>(
    path: string,
    opts: FetchOptions = {}
  ): Promise<T> {
    const url = joinUrl(BASE, path);

    const res = await fetch(url, {
      method: opts.method || "GET",
      ...opts,
      credentials: opts.credentials ?? "include",
      headers: this.makeHeaders(opts.headers as HeadersInit, opts.formData),
    });

    const data = await this.parseResponse(res);

    if (!res.ok) {
      const message =
        (data && (data.message || (data.error as string))) ||
        `HTTP ${res.status} ${res.statusText}`;
      throw new Error(message);
    }
    return data as T;
  }

  // -------------------- Health --------------------
  health() {
    return this.request<{ status: string; timestamp: string }>("/health");
  }

  // -------------------- Auth --------------------
  async adminLogin(email: string, password: string) {
    const res: any = await this.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (!res?.user || res.user.role !== "admin") {
      throw new Error(res?.message || "Admin access required");
    }
    return res;
  }

  userLogin(email: string, password: string) {
    return this.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  }

  userSignup(
    name: string,
    email: string,
    phone: string,
    password: string,
    confirmPassword: string
  ) {
    return this.request("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name, email, phone, password, confirmPassword }),
    });
  }

  getCurrentUser() {
    return this.request("/auth/me");
  }

  async logout() {
    const r = await this.request("/auth/logout", { method: "POST" });
    this.clearToken();
    return r;
  }

  // -------------------- Properties --------------------
  getProperties(status?: string) {
    return this.request(`/properties${buildQuery({ status })}`);
  }

  getPropertiesByCity(city: string) {
    return this.request(`/properties/city/${encodeURIComponent(city)}`);
  }

  getProperty(id: string) {
    return this.request(`/properties/${id}`);
  }

  getAdminProperties() {
    return this.request("/properties/admin/all");
  }

  getMyProperties() {
    return this.request("/properties/my");
  }

  createProperty(data: Json | FormData) {
    const isFD = typeof FormData !== "undefined" && data instanceof FormData;
    return this.request("/properties", {
      method: "POST",
      body: isFD ? (data as FormData) : JSON.stringify(data),
      formData: isFD,
    });
  }

  updateProperty(id: string, data: Json | FormData) {
    const isFD = typeof FormData !== "undefined" && data instanceof FormData;
    return this.request(`/properties/${id}`, {
      method: "PUT",
      body: isFD ? (data as FormData) : JSON.stringify(data),
      formData: isFD,
    });
  }

  deleteProperty(id: string) {
    return this.request(`/properties/${id}`, { method: "DELETE" });
  }

  // -------------------- Enquiries --------------------
  createEnquiry(data: Json) {
    return this.request("/enquiries", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  getEnquiries(status?: string) {
    return this.request(`/enquiries${buildQuery({ status })}`);
  }

  getEnquiry(id: string) {
    return this.request(`/enquiries/${id}`);
  }

  updateEnquiryStatus(id: string, status: string) {
    return this.request(`/enquiries/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  deleteEnquiry(id: string) {
    return this.request(`/enquiries/${id}`, { method: "DELETE" });
  }

  // -------------------- Users --------------------
  getUsers() {
    return this.request("/users");
  }

  getUser(id: string) {
    return this.request(`/users/${id}`);
  }

  updateUserStatus(id: string, status: string) {
    return this.request(`/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  deleteUser(id: string) {
    return this.request(`/users/${id}`, { method: "DELETE" });
  }

  // -------------------- Pages --------------------
  getPage(slug: string) {
    return this.request(`/pages/${encodeURIComponent(slug)}`);
  }

  createPage(data: Json) {
    return this.request("/pages", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  updatePage(id: string, data: Json) {
    return this.request(`/pages/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  deletePage(id: string) {
    return this.request(`/pages/${id}`, { method: "DELETE" });
  }

  getAdminPages() {
    return this.request("/pages/admin/list");
  }

  // -------------------- Payments --------------------
  createPaymentIntent(data: {
    amount: number;
    currency?: string;
    propertyId?: string;
    packageId?: string;
    notes?: any;
  }) {
    return this.request("/payments/create-intent", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  adminMarkPaymentSuccess(id: string) {
    return this.request(`/payments/admin/${id}/mark-success`, {
      method: "PUT",
    });
  }

  // -------------------- Transactions --------------------
  createTransaction(data: Json) {
    return this.request("/transactions", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  getTransactions(status?: string) {
    return this.request(`/transactions${buildQuery({ status })}`);
  }

  getTransaction(id: string) {
    return this.request(`/transactions/${id}`);
  }

  updateTransactionStatus(id: string, status: string) {
    return this.request(`/transactions/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  updateTransactionNotes(id: string, notes: string) {
    return this.request(`/transactions/${id}/notes`, {
      method: "PATCH",
      body: JSON.stringify({ notes }),
    });
  }

  getTransactionStats() {
    return this.request("/transactions/admin/stats");
  }

  // -------------------- Packages --------------------
  getPackages() {
    return this.request("/packages");
  }

  getPackage(id: string) {
    return this.request(`/packages/${id}`);
  }

  createPackage(data: Json) {
    return this.request("/packages", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  updatePackage(id: string, data: Json) {
    return this.request(`/packages/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  deletePackage(id: string) {
    return this.request(`/packages/${id}`, { method: "DELETE" });
  }

  getAdminPackages() {
    return this.request("/packages/admin/all");
  }

  // -------------------- Banners --------------------
  getBanners() {
    return this.request("/banners");
  }

  getAllBanners() {
    return this.request("/banners/admin/all");
  }

  createBanner(data: Json | FormData) {
    const isFD = typeof FormData !== "undefined" && data instanceof FormData;
    return this.request("/banners", {
      method: "POST",
      body: isFD ? (data as FormData) : JSON.stringify(data),
      formData: isFD,
    });
  }

  updateBanner(id: string, data: Json | FormData) {
    const isFD = typeof FormData !== "undefined" && data instanceof FormData;
    return this.request(`/banners/${id}`, {
      method: "PUT",
      body: isFD ? (data as FormData) : JSON.stringify(data),
      formData: isFD,
    });
  }

  deleteBanner(id: string) {
    return this.request(`/banners/${id}`, { method: "DELETE" });
  }

  // -------------------- Gallery --------------------
  getGalleryItems() {
    return this.request("/gallery");
  }

  getAllGalleryItems() {
    return this.request("/gallery/admin/all");
  }

  createGalleryItem(data: Json | FormData) {
    const isFD = typeof FormData !== "undefined" && data instanceof FormData;
    return this.request("/gallery", {
      method: "POST",
      body: isFD ? (data as FormData) : JSON.stringify(data),
      formData: isFD,
    });
  }

  updateGalleryItem(id: string, data: Json | FormData) {
    const isFD = typeof FormData !== "undefined" && data instanceof FormData;
    return this.request(`/gallery/${id}`, {
      method: "PUT",
      body: isFD ? (data as FormData) : JSON.stringify(data),
      formData: isFD,
    });
  }

  deleteGalleryItem(id: string) {
    return this.request(`/gallery/${id}`, { method: "DELETE" });
  }

  reorderGalleryItems(items: Array<{ _id: string; order: number }>) {
    return this.request("/gallery/reorder", {
      method: "PUT",
      body: JSON.stringify({ items }),
    });
  }
}

export const api = new ApiClient();
export default api;
