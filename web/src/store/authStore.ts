import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser } from '@/types/auth';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  setSession: (user: AuthUser, accessToken: string, refreshToken: string) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      setSession: (user, accessToken, refreshToken) => set({ user, accessToken, refreshToken, isAuthenticated: true }),
      clearSession: () => set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false }),
    }),
    {
      name: 'fleet-readiness-auth',
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

/** True once the persisted auth state has been read back from localStorage.
 * On first client render this is briefly false even for a logged-in user (SSR
 * has no localStorage, so the store starts at its unauthenticated default) —
 * gate any isAuthenticated-based redirect on this to avoid a false bounce to /login. */
export function useAuthHasHydrated(): boolean {
  // Must start `false` unconditionally and only touch `.persist` inside the effect:
  // during SSR there's no localStorage, so zustand's storage factory throws internally
  // and `useAuthStore.persist` isn't the real API yet — reading it during the
  // server/lazy-init render (rather than post-mount, client-only) crashes the page.
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    setHasHydrated(useAuthStore.persist.hasHydrated());
    return useAuthStore.persist.onFinishHydration(() => setHasHydrated(true));
  }, []);

  return hasHydrated;
}
