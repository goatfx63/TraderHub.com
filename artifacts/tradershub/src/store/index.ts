import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthUser {
  id: number;
  email: string;
  displayName: string;
  username: string;
  isAdmin: boolean;
  avatarUrl?: string | null;
}

interface AppState {
  isSidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  activeSymbol: string;
  setActiveSymbol: (symbol: string) => void;
  token: string | null;
  user: AuthUser | null;
  accountType: 'demo' | 'real';
  setAuth: (token: string, user: AuthUser) => void;
  clearAuth: () => void;
  setAccountType: (type: 'demo' | 'real') => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      isSidebarCollapsed: false,
      setSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),
      activeSymbol: 'BTCUSD',
      setActiveSymbol: (symbol) => set({ activeSymbol: symbol }),
      token: null,
      user: null,
      accountType: 'demo',
      setAuth: (token, user) => set({ token, user }),
      clearAuth: () => set({ token: null, user: null }),
      setAccountType: (accountType) => set({ accountType }),
    }),
    {
      name: 'tradershub-store',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        accountType: state.accountType,
        isSidebarCollapsed: state.isSidebarCollapsed,
        activeSymbol: state.activeSymbol,
      }),
    }
  )
);
