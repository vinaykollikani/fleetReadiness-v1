import Head from 'next/head';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import WorkOrdersList from '@/components/WorkOrdersList';

export default function WorkOrdersPage() {
  const { isAuthenticated, accessToken } = useRequireAuth();

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  return (
    <>
      <Head>
        <title>Work Orders · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-7xl">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Work Orders</h1>
        <WorkOrdersList accessToken={accessToken} />
      </div>
    </>
  );
}
