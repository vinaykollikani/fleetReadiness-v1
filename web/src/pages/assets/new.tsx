import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { assetApi } from '@/services/assetApi';
import { ApiError } from '@/services/api';
import AssetForm, { AssetFormValues } from '@/components/AssetForm';
import type { AssetType } from '@/types/asset';

const MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

export default function NewAssetPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();

  const createMutation = useMutation({
    mutationFn: (values: AssetFormValues) =>
      assetApi.create(accessToken as string, {
        code: values.code,
        name: values.name,
        asset_type: values.asset_type as AssetType,
        status: values.status || undefined,
        serial_number: values.serial_number || undefined,
        manufacturer: values.manufacturer || undefined,
        model: values.model || undefined,
        location_id: values.location_id || undefined,
        metadata: values.notes ? { notes: values.notes } : undefined,
      }),
    onSuccess: (asset) => {
      toast.success(`Asset ${asset.code} created`);
      router.push(`/assets/${asset.id}`);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to create the asset. Please try again.');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canManage = user?.roles.some((role) => MANAGE_ROLES.includes(role)) ?? false;

  return (
    <>
      <Head>
        <title>New Asset · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-3xl">
        <Link href="/assets" className="text-sm text-blue-600 hover:text-blue-700">
          ← Back to Assets
        </Link>
        <div className="mb-6 mt-2">
          <h1 className="text-2xl font-bold text-gray-900">New Asset</h1>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
          {canManage ? (
            <AssetForm
              accessToken={accessToken}
              submitting={createMutation.isPending}
              submitLabel="Create Asset"
              onCancel={() => router.push('/assets')}
              onSubmit={async (values) => {
                await createMutation.mutateAsync(values);
              }}
            />
          ) : (
            <p className="text-sm text-gray-600">Your role does not have permission to create assets.</p>
          )}
        </div>
      </div>
    </>
  );
}
