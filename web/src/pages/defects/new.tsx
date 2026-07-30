import { useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { defectApi } from '@/services/defectApi';
import { ApiError } from '@/services/api';
import DefectForm, { DefectFormValues } from '@/components/DefectForm';
import { useDefectFormStore } from '@/store/defectFormStore';
import { deriveTitleFromDescription } from '@/lib/defects';

const VIEWER_ONLY_ROLES = new Set(['viewer']);

export default function NewDefectPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const resetPhotos = useDefectFormStore((state) => state.reset);

  // Clear staged photo previews (and revoke their object URLs) when leaving the page.
  useEffect(() => () => resetPhotos(), [resetPhotos]);

  const createMutation = useMutation({
    mutationFn: ({ values, photos }: { values: DefectFormValues; photos: File[] }) =>
      defectApi.create(accessToken as string, {
        asset_id: values.asset_id,
        title: deriveTitleFromDescription(values.description),
        description: values.description,
        severity: values.severity,
        photos,
      }),
    onSuccess: (defect) => {
      toast.success('Defect reported successfully!');
      resetPhotos();
      setTimeout(() => router.push(`/defects/${defect.id}`), 1000);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to report the defect. Please try again.');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canReport = !user?.roles.every((role) => VIEWER_ONLY_ROLES.has(role));

  return (
    <>
      <Head>
        <title>Report Defect · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-2xl">
        <Link href="/defects" className="text-sm text-blue-600 hover:text-blue-700">
          ← Back to Defects
        </Link>
        <div className="mt-2 mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Report Defect</h1>
          <p className="mt-1 text-sm text-gray-600">Describe the issue you found</p>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          {canReport ? (
            <DefectForm
              accessToken={accessToken}
              submitting={createMutation.isPending}
              onCancel={() => router.push('/defects')}
              onSubmit={async (values, photos) => {
                await createMutation.mutateAsync({ values, photos });
              }}
            />
          ) : (
            <p className="text-sm text-gray-600">Your role does not have permission to report defects.</p>
          )}
        </div>
      </div>
    </>
  );
}
