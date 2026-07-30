import { useEffect, useState } from 'react';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Toaster } from 'react-hot-toast';
import AppLayout from '@/components/Layout/AppLayout';
import { useAuthHasHydrated, useAuthStore } from '@/store/authStore';
import '@/styles/globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
// Asset codes, timestamps, and stat figures render in mono across the marketing site.
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono' });

const PUBLIC_ROUTE_PREFIXES = ['/login', '/signup', '/onboarding', '/forgot-password', '/reset-password'];

// The public marketing site. These are matched exactly rather than by prefix — '/' as a
// prefix would match every route in the app and disable the auth redirect entirely.
const PUBLIC_ROUTES = ['/', '/about', '/contact', '/privacy', '/terms'];

function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_ROUTES.includes(pathname)) return true;
  return PUBLIC_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export default function App({ Component, pageProps }: AppProps) {
  const [queryClient] = useState(() => new QueryClient());
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasHydrated = useAuthHasHydrated();
  const publicRoute = isPublicRoute(router.pathname);

  useEffect(() => {
    if (hasHydrated && !publicRoute && !isAuthenticated) {
      router.replace('/login');
    }
  }, [hasHydrated, publicRoute, isAuthenticated, router]);

  const page = <Component {...pageProps} />;
  // Wait for hydration before deciding whether to show the authenticated chrome, so a
  // logged-in user's very first client render doesn't briefly flash bare/unlayouted
  // content (localStorage-backed auth state isn't available yet during SSR).
  const showAppLayout = !publicRoute && hasHydrated && isAuthenticated;

  return (
    <QueryClientProvider client={queryClient}>
      <div className={`${inter.variable} ${jetbrainsMono.variable} font-sans`}>
        <Toaster position="top-right" />
        {showAppLayout ? <AppLayout>{page}</AppLayout> : page}
      </div>
    </QueryClientProvider>
  );
}
