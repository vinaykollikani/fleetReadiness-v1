import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { technicianApi } from '@/services/technicianApi';
import { ApiError } from '@/services/api';
import TechnicianForm, { TechnicianFormValues } from '@/components/TechnicianForm';

const CREATE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

export default function NewTechnicianPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();

  const createMutation = useMutation({
    mutationFn: (values: TechnicianFormValues) =>
      technicianApi.create(accessToken as string, {
        user_id: values.user_id,
        employee_code: values.employee_code || undefined,
        location_id: values.location_id || undefined,
      }),
    onSuccess: (technician) => {
      toast.success('Technician created');
      router.push(`/technicians/${technician.id}`);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to create the technician. Please try again.');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canCreate = user?.roles.some((role) => CREATE_ROLES.includes(role)) ?? false;

  return (
    <>
      <Head>
        <title>New Technician · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-2xl">
        <Link href="/technicians" className="text-sm text-blue-600 hover:text-blue-700">
          ← Back to Technicians
        </Link>
        <div className="mb-6 mt-2">
          <h1 className="text-2xl font-bold text-gray-900">New Technician</h1>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
          {canCreate ? (
            <TechnicianForm
              accessToken={accessToken}
              mode="create"
              submitting={createMutation.isPending}
              submitLabel="Create Technician"
              onCancel={() => router.push('/technicians')}
              onSubmit={async (values) => {
                await createMutation.mutateAsync(values);
              }}
            />
          ) : (
            <p className="text-sm text-gray-600">Your role does not have permission to create technicians.</p>
          )}
        </div>
      </div>
    </>
  );
}
