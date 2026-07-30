import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { caseApi } from '@/services/caseApi';
import { ApiError } from '@/services/api';
import CaseForm, { CaseFormValues } from '@/components/CaseForm';

export default function NewCasePage() {
  const router = useRouter();
  const { isAuthenticated, accessToken } = useRequireAuth();

  const createMutation = useMutation({
    mutationFn: (values: CaseFormValues) =>
      caseApi.create(accessToken as string, {
        asset_id: values.asset_id,
        title: values.title,
        description: values.description || undefined,
        priority: values.priority,
        defect_id: values.defect_id || undefined,
      }),
    onSuccess: (createdCase) => {
      toast.success(`Case ${createdCase.case_number} created`);
      router.push(`/cases/${createdCase.id}`);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to create the case. Please try again.');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  return (
    <>
      <Head>
        <title>New Maintenance Case · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-2xl">
        <Link href="/cases" className="text-sm text-blue-600 hover:text-blue-700">
          ← Back to Cases
        </Link>
        <div className="mt-2 mb-6">
          <h1 className="text-2xl font-bold text-gray-900">New Maintenance Case</h1>
          <p className="mt-1 text-sm text-gray-600">Create a case from a reported defect or manually</p>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <CaseForm
            accessToken={accessToken}
            submitting={createMutation.isPending}
            onCancel={() => router.push('/cases')}
            onSubmit={async (values) => {
              await createMutation.mutateAsync(values);
            }}
          />
        </div>
      </div>
    </>
  );
}
