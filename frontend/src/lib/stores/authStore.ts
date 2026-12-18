import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Organization {
  id: string;
  name: string;
  role: string;
}

interface User {
  id: string;
  email: string;
  name: string;
  isSystemAdmin: boolean;
  currentOrganization?: Organization;
  availableOrganizations: Organization[];
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isBootstrapping: boolean;
  setAuth: (user: User, accessToken: string) => void;
  setAccessToken: (accessToken: string) => void;
  setBootstrapping: (isBootstrapping: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    set => ({
      user: null,
      accessToken: null,
      isBootstrapping: true,

      setAuth: (user, accessToken) => {
        set({
          user,
          accessToken,
          isBootstrapping: false,
        });
      },

      setAccessToken: accessToken => {
        set({ accessToken });
      },

      setBootstrapping: isBootstrapping => {
        set({ isBootstrapping });
      },

      logout: () => {
        set({
          user: null,
          accessToken: null,
          isBootstrapping: false,
        });
      },
    }),
    {
      name: 'paytrack-auth',
      partialize: state => ({
        user: state.user,
      }),
      merge: (persistedState, currentState) => ({
        ...currentState,
        user: (persistedState as Partial<AuthState> | undefined)?.user ?? null,
        accessToken: null,
      }),
    }
  )
);

// Selector para isAuthenticated
export const isAuthenticated = (state: AuthState) => !!state.accessToken;
