import Head from 'next/head';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import CasesList from '@/components/CasesList';

export default function CasesPage() {
  const { isAuthenticated, accessToken } = useRequireAuth();

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  return (
    <>
      <Head>
        <title>Maintenance Cases · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Maintenance Cases</h1>
        <CasesList accessToken={accessToken} />
      </div>
    </>
  );
}
