import Head from 'next/head';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import DefectsList from '@/components/DefectsList';

export default function DefectsPage() {
  const { isAuthenticated, accessToken } = useRequireAuth();

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  return (
    <>
      <Head>
        <title>Defects · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Defects</h1>
        <DefectsList accessToken={accessToken} />
      </div>
    </>
  );
}
