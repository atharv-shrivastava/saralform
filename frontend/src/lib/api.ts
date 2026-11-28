import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1";

export const API_ROOT_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("saralform_token");
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || "";
      const isAuthAction =
        url.includes("/auth/login") ||
        url.includes("/auth/register") ||
        url.includes("/privacy/account");
      if (!isAuthAction) {
        localStorage.removeItem("saralform_token");
        localStorage.removeItem("saralform_user");
        if (
          !window.location.pathname.startsWith("/login") &&
          !window.location.pathname.startsWith("/register") &&
          window.location.pathname !== "/"
        ) {
          window.location.href = "/login";
        }
      }
    }
    return Promise.reject(error);
  }
);

export interface ApiSuccessEnvelope<T> {
  data: T;
  requestId: string;
}

export interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: unknown[];
  };
  detail?: string;
  requestId?: string;
}

export function unwrapData<T>(payload: ApiSuccessEnvelope<T> | T): T {
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as ApiSuccessEnvelope<T>).data;
  }
  return payload as T;
}

export function extractApiError(err: unknown, fallback = "Something went wrong. Please try again."): {
  code: string;
  message: string;
  requestId?: string;
} {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorEnvelope | undefined;
    if (body?.error?.message) {
      return {
        code: body.error.code || "API_ERROR",
        message: body.error.message,
        requestId: body.requestId,
      };
    }
    if (typeof body?.detail === "string") {
      return { code: "API_ERROR", message: body.detail };
    }
    if (!err.response) {
      return {
        code: "NETWORK_ERROR",
        message: "Cannot reach the core API server. Make sure the backend is running on port 8000.",
      };
    }
  }
  return { code: "UNKNOWN_ERROR", message: fallback };
}

export function resolveBackendUrl(relativePath: string): string {
  if (!relativePath) return "";
  if (relativePath.startsWith("http://") || relativePath.startsWith("https://")) {
    return relativePath;
  }
  return `${API_ROOT_URL}${relativePath}`;
}

export default apiClient;
