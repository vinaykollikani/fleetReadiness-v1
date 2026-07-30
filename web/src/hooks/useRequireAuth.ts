import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuthStore, useAuthHasHydrated } from '@/store/authStore';

/** Redirects to /login when unauthenticated; returns the current auth state so
 * pages can bail out of rendering until the redirect takes effect. */
export function useRequireAuth() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const hasHydrated = useAuthHasHydrated();

  useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.replace('/login');
    }
  }, [hasHydrated, isAuthenticated, router]);

  return { isAuthenticated: hasHydrated && isAuthenticated, accessToken, user };
}
