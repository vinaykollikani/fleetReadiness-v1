import Head from 'next/head';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import AssetsList from '@/components/AssetsList';

export default function AssetsPage() {
  const { isAuthenticated, accessToken } = useRequireAuth();

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  return (
    <>
      <Head>
        <title>Fleet Assets · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <h1 className="mb-6 text-2xl font-bold text-gray-900">Fleet Assets</h1>
        <AssetsList accessToken={accessToken} />
      </div>
    </>
  );
}
