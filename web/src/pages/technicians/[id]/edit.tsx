import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { technicianApi } from '@/services/technicianApi';
import { ApiError } from '@/services/api';
import TechnicianForm, { TechnicianFormValues } from '@/components/TechnicianForm';

const MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

export default function EditTechnicianPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;

  const technicianQuery = useQuery({
    queryKey: ['technician', id],
    queryFn: () => technicianApi.getById(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  const updateMutation = useMutation({
    mutationFn: (values: TechnicianFormValues) =>
      technicianApi.update(accessToken as string, id as string, {
        employee_code: values.employee_code || undefined,
        location_id: values.location_id || undefined,
        status: values.status,
      }),
    onSuccess: (technician) => {
      toast.success('Technician updated');
      router.push(`/technicians/${technician.id}`);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update the technician. Please try again.');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canManage = user?.roles.some((role) => MANAGE_ROLES.includes(role)) ?? false;
  const data = technicianQuery.data;

  return (
    <>
      <Head>
        <title>Edit Technician · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-2xl">
        <Link href={id ? `/technicians/${id}` : '/technicians'} className="text-sm text-blue-600 hover:text-blue-700">
          ← Back to Technician
        </Link>
        <div className="mb-6 mt-2">
          <h1 className="text-2xl font-bold text-gray-900">Edit Technician</h1>
        </div>

        {technicianQuery.isLoading && <div className="h-64 animate-pulse rounded-lg bg-gray-100" />}

        {technicianQuery.isError && !technicianQuery.isLoading && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="mb-3 text-sm text-gray-600">Failed to load this technician, retry</p>
            <button
              type="button"
              onClick={() => technicianQuery.refetch()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {data && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
            {canManage ? (
              <TechnicianForm
                accessToken={accessToken}
                mode="edit"
                initialValues={{ employee_code: data.employee_code ?? '', location_id: data.location_id ?? '', status: data.status }}
                submitting={updateMutation.isPending}
                submitLabel="Save Changes"
                onCancel={() => router.push(`/technicians/${id}`)}
                onSubmit={async (values) => {
                  await updateMutation.mutateAsync(values);
                }}
              />
            ) : (
              <p className="text-sm text-gray-600">Your role does not have permission to edit technicians.</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
