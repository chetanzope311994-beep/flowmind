import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 30_000,
});

// Attach JWT from localStorage on every request
apiClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("flowmind-auth");
      if (raw) {
        const state = JSON.parse(raw);
        const token = state?.state?.accessToken;
        if (token && !config.headers.Authorization) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
    } catch {
      // ignore parse errors
    }
  }
  return config;
});

// On 401, clear auth and redirect to login
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("flowmind-auth");
      if (!window.location.pathname.startsWith("/auth")) {
        window.location.href = "/auth/login";
      }
    }
    return Promise.reject(err);
  }
);

// ── Typed API helpers ──────────────────────────────────────────────────────

export const workflowsApi = {
  list: () => apiClient.get("/api/v1/workflows/"),
  get: (id: number) => apiClient.get(`/api/v1/workflows/${id}`),
  create: (data: object) => apiClient.post("/api/v1/workflows/", data),
  update: (id: number, data: object) => apiClient.patch(`/api/v1/workflows/${id}`, data),
  delete: (id: number) => apiClient.delete(`/api/v1/workflows/${id}`),
  run: (id: number, input: object) => apiClient.post(`/api/v1/workflows/${id}/run`, { input_data: input }),
  getRuns: (id: number) => apiClient.get(`/api/v1/workflows/${id}/runs`),
  getRun: (wfId: number, runId: number) => apiClient.get(`/api/v1/workflows/${wfId}/runs/${runId}`),
};

export const documentsApi = {
  list: () => apiClient.get("/api/v1/documents/"),
  get: (id: number) => apiClient.get(`/api/v1/documents/${id}`),
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiClient.post("/api/v1/documents/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  delete: (id: number) => apiClient.delete(`/api/v1/documents/${id}`),
  reprocess: (id: number) => apiClient.post(`/api/v1/documents/${id}/reprocess`),
};

export const agentsApi = {
  run: (goal: string, context: object) => apiClient.post("/api/v1/agents/run", { goal, context }),
  plan: (goal: string, context: object) => apiClient.post("/api/v1/agents/plan", { goal, context }),
  tools: () => apiClient.get("/api/v1/agents/tools"),
};

export const usersApi = {
  me: () => apiClient.get("/api/v1/users/me"),
  usage: () => apiClient.get("/api/v1/users/me/usage"),
  update: (data: object) => apiClient.patch("/api/v1/users/me", data),
};
