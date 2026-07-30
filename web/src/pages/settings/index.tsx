import { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { organizationApi } from '@/services/organizationApi';
import { userApi } from '@/services/userApi';
import { ApiError } from '@/services/api';
import { formatDate } from '@/lib/defects';
import type { AppUserRole } from '@/types/user';

type Tab = 'organization' | 'users' | 'billing';

const TABS: { key: Tab; label: string }[] = [
  { key: 'organization', label: 'Organization' },
  { key: 'users', label: 'Users' },
  { key: 'billing', label: 'Billing (coming soon)' },
];

// Matches the backend's PATCH /users/:id/role validator exactly — a user's role
// can display as something outside this list (e.g. compliance_officer), but can
// only be *changed* to one of these.
const ASSIGNABLE_ROLES: AppUserRole[] = ['admin', 'fleet_manager', 'maintenance_supervisor', 'technician', 'viewer'];
const ROLE_LABELS: Record<AppUserRole, string> = {
  admin: 'Admin',
  fleet_manager: 'Fleet Manager',
  maintenance_supervisor: 'Maintenance Supervisor',
  technician: 'Technician',
  compliance_officer: 'Compliance Officer',
  viewer: 'Viewer',
};

function OrganizationTab({ accessToken }: { accessToken: string }) {
  const orgQuery = useQuery({
    queryKey: ['organization', 'me'],
    queryFn: () => organizationApi.me(accessToken),
    enabled: Boolean(accessToken),
  });

  if (orgQuery.isLoading) {
    return <div className="h-40 animate-pulse rounded-lg bg-gray-100" />;
  }

  if (orgQuery.isError) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
        <p className="mb-3 text-sm text-gray-600">Failed to load organization info, retry</p>
        <button
          type="button"
          onClick={() => orgQuery.refetch()}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Retry
        </button>
      </div>
    );
  }

  const org = orgQuery.data;
  if (!org) return null;

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <h3 className="mb-4 text-sm font-semibold text-gray-900">Organization Info</h3>
      <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-gray-500">Name</dt>
          <dd className="text-gray-900">{org.name}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Slug</dt>
          <dd className="font-mono text-gray-900">{org.slug}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Plan</dt>
          <dd className="text-gray-900">{org.plan ?? 'No plan configured'}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Created</dt>
          <dd className="text-gray-900">{formatDate(org.created_at)}</dd>
        </div>
      </dl>
    </div>
  );
}

function UsersTab({ accessToken, currentUserId }: { accessToken: string; currentUserId: string }) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const usersQuery = useQuery({
    queryKey: ['users', page],
    queryFn: () => userApi.list(accessToken, { page, limit: 20 }),
    enabled: Boolean(accessToken),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: AppUserRole }) => userApi.updateRole(accessToken, id, role),
    onSuccess: () => {
      toast.success('Role updated');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Failed to update role'),
  });

  const pagination = usersQuery.data?.pagination;

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Name</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Email</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Role</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Status</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Joined</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {usersQuery.isLoading &&
              Array.from({ length: 5 }).map((_, index) => (
                <tr key={index}>
                  {Array.from({ length: 6 }).map((__, cell) => (
                    <td key={cell} className="px-4 py-4">
                      <div className="h-4 animate-pulse rounded bg-gray-100" />
                    </td>
                  ))}
                </tr>
              ))}

            {usersQuery.isError && !usersQuery.isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <p className="mb-3 text-sm text-gray-600">Failed to load users, retry</p>
                  <button
                    type="button"
                    onClick={() => usersQuery.refetch()}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Retry
                  </button>
                </td>
              </tr>
            )}

            {!usersQuery.isLoading && !usersQuery.isError && (usersQuery.data?.data.length ?? 0) === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-500">
                  No users found
                </td>
              </tr>
            )}

            {!usersQuery.isLoading &&
              usersQuery.data?.data.map((row) => {
                const isSelf = row.id === currentUserId;
                const roleKnown = row.role != null;
                const roleAssignable = roleKnown && ASSIGNABLE_ROLES.includes(row.role as AppUserRole);
                return (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-4 py-4 text-sm font-medium text-gray-900">
                      {row.first_name} {row.last_name}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-700">{row.email}</td>
                    <td className="px-4 py-4 text-sm text-gray-700">{roleKnown ? ROLE_LABELS[row.role as AppUserRole] : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm capitalize text-gray-700">{row.status}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-500">{formatDate(row.created_at)}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-sm">
                      {isSelf ? (
                        <span className="text-xs text-gray-400">Can&apos;t change your own role</span>
                      ) : (
                        <select
                          value={roleAssignable ? row.role! : ''}
                          disabled={updateRoleMutation.isPending}
                          onChange={(event) => updateRoleMutation.mutate({ id: row.id, role: event.target.value as AppUserRole })}
                          className="rounded-lg border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {!roleAssignable && <option value="">{roleKnown ? ROLE_LABELS[row.role as AppUserRole] : 'No role'}</option>}
                          {ASSIGNABLE_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
          <p className="text-sm text-gray-600">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((prev) => prev - 1)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((prev) => prev + 1)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { isAuthenticated, accessToken, user } = useRequireAuth();
  const [tab, setTab] = useState<Tab>('organization');

  const isAdmin = user?.roles.includes('admin') ?? false;

  useEffect(() => {
    if (isAuthenticated && user && !isAdmin) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, user, isAdmin, router]);

  if (!isAuthenticated || !accessToken || !user || !isAdmin) {
    return null;
  }

  return (
    <>
      <Head>
        <title>Settings · Fleet Readiness</title>
      </Head>
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-6 text-2xl font-bold text-gray-900">Settings</h1>

        <div className="mb-6 flex gap-6 border-b border-gray-200">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`border-b-2 px-1 pb-3 text-sm font-medium transition ${
                tab === item.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'organization' && <OrganizationTab accessToken={accessToken} />}
        {tab === 'users' && <UsersTab accessToken={accessToken} currentUserId={user.id} />}

        {tab === 'billing' && (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow">
            <p className="text-sm text-gray-600">Billing coming soon.</p>
          </div>
        )}
      </div>
    </>
  );
}
