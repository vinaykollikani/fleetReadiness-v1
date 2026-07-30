import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { assetApi } from '@/services/assetApi';
import { ApiError } from '@/services/api';
import AssetForm, { assetToFormValues, AssetFormValues } from '@/components/AssetForm';
import type { AssetType } from '@/types/asset';

const MANAGE_ROLES = ['admin', 'fleet_manager', 'maintenance_supervisor'];

export default function EditAssetPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const id = typeof router.query.id === 'string' ? router.query.id : undefined;

  const assetQuery = useQuery({
    queryKey: ['asset', id],
    queryFn: () => assetApi.getById(accessToken as string, id as string),
    enabled: Boolean(accessToken && id),
  });

  const updateMutation = useMutation({
    mutationFn: (values: AssetFormValues) =>
      assetApi.update(accessToken as string, id as string, {
        name: values.name,
        asset_type: values.asset_type as AssetType,
        status: values.status || undefined,
        serial_number: values.serial_number || undefined,
        manufacturer: values.manufacturer || undefined,
        model: values.model || undefined,
        location_id: values.location_id || undefined,
        metadata: { ...(assetQuery.data?.metadata ?? {}), notes: values.notes || undefined },
      }),
    onSuccess: (asset) => {
      toast.success(`Asset ${asset.code} updated`);
      router.push(`/assets/${asset.id}`);
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Failed to update the asset. Please try again.');
    },
  });

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  const canManage = user?.roles.some((role) => MANAGE_ROLES.includes(role)) ?? false;
  const data = assetQuery.data;

  return (
    <>
      <Head>
        <title>{data ? `Edit ${data.code} · Fleet Readiness` : 'Edit Asset · Fleet Readiness'}</title>
      </Head>
      <div className="mx-auto max-w-3xl">
        <Link href={id ? `/assets/${id}` : '/assets'} className="text-sm text-blue-600 hover:text-blue-700">
          ← Back to Asset
        </Link>
        <div className="mb-6 mt-2">
          <h1 className="text-2xl font-bold text-gray-900">Edit Asset</h1>
        </div>

        {assetQuery.isLoading && <div className="h-64 animate-pulse rounded-lg bg-gray-100" />}

        {assetQuery.isError && !assetQuery.isLoading && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="mb-3 text-sm text-gray-600">Failed to load this asset, retry</p>
            <button
              type="button"
              onClick={() => assetQuery.refetch()}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Retry
            </button>
          </div>
        )}

        {data && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
            {canManage ? (
              <AssetForm
                accessToken={accessToken}
                initialValues={assetToFormValues(data)}
                submitting={updateMutation.isPending}
                submitLabel="Save Changes"
                onCancel={() => router.push(`/assets/${id}`)}
                onSubmit={async (values) => {
                  await updateMutation.mutateAsync(values);
                }}
              />
            ) : (
              <p className="text-sm text-gray-600">Your role does not have permission to edit assets.</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
