import { create } from "zustand";
import { persist } from "zustand/middleware";
import { apiClient } from "@/lib/api";

interface User {
  id: number;
  email: string;
  full_name: string;
  plan: string;
  is_admin: boolean;
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => void;
  fetchMe: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isLoading: false,

      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const resp = await apiClient.post("/api/v1/auth/login", { email, password });
          const { access_token, refresh_token } = resp.data;
          set({ accessToken: access_token, refreshToken: refresh_token });
          // fetch user profile
          const me = await apiClient.get("/api/v1/users/me", {
            headers: { Authorization: `Bearer ${access_token}` },
          });
          set({ user: me.data, isLoading: false });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      register: async (email, fullName, password) => {
        set({ isLoading: true });
        try {
          await apiClient.post("/api/v1/auth/register", {
            email,
            full_name: fullName,
            password,
          });
          // Auto-login after registration
          await get().login(email, password);
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      logout: () => {
        set({ user: null, accessToken: null, refreshToken: null });
      },

      fetchMe: async () => {
        const token = get().accessToken;
        if (!token) return;
        try {
          const resp = await apiClient.get("/api/v1/users/me", {
            headers: { Authorization: `Bearer ${token}` },
          });
          set({ user: resp.data });
        } catch {
          set({ user: null, accessToken: null });
        }
      },
    }),
    {
      name: "flowmind-auth",
      partialize: (s) => ({
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
        user: s.user,
      }),
    }
  )
);
