import { useState, type FormEvent } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { EnvelopeIcon } from '@heroicons/react/24/outline';
import { authApi, ApiError } from '@/services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [organizationSlug, setOrganizationSlug] = useState('');
  const [sent, setSent] = useState(false);

  const mutation = useMutation({
    mutationFn: () => authApi.forgotPassword(email.trim(), organizationSlug.trim().toLowerCase()),
    onSuccess: () => setSent(true),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate();
  };

  const errorMessage =
    mutation.error instanceof ApiError ? mutation.error.message : mutation.error ? 'Something went wrong. Please try again.' : null;

  return (
    <>
      <Head>
        <title>Reset Password · Fleet Readiness</title>
      </Head>
      <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold text-gray-900">Fleet Readiness</h1>
            <p className="mt-2 text-sm text-gray-600">Reset your password</p>
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
            {sent ? (
              // The API returns the same response whether or not the account exists,
              // so this copy must not imply the address was found.
              <div className="text-center">
                <EnvelopeIcon className="mx-auto h-12 w-12 text-status-ready" aria-hidden="true" />
                <p className="mt-4 font-semibold text-gray-900">Check your email</p>
                <p className="mt-2 text-sm text-gray-600">
                  If an account matches <span className="font-medium text-gray-900">{email}</span> in that organization,
                  we&apos;ve sent a reset link. It expires in one hour.
                </p>
                <Link href="/login" className="mt-6 inline-block text-sm font-medium text-blue-600 hover:text-blue-700">
                  Back to sign in
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                {errorMessage && (
                  <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    {errorMessage}
                  </div>
                )}

                <div className="mb-4">
                  <label htmlFor="organizationSlug" className="mb-1 block text-sm font-medium text-gray-700">
                    Organization
                  </label>
                  <input
                    id="organizationSlug"
                    type="text"
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={organizationSlug}
                    onChange={(event) => setOrganizationSlug(event.target.value)}
                    disabled={mutation.isPending}
                    placeholder="your-org-slug"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                </div>

                <div className="mb-6">
                  <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    disabled={mutation.isPending}
                    placeholder="you@company.com"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={mutation.isPending || !email.trim() || !organizationSlug.trim()}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
                >
                  {mutation.isPending ? 'Sending…' : 'Send Reset Link'}
                </button>

                <p className="mt-4 text-center text-sm text-gray-600">
                  <Link href="/login" className="font-medium text-blue-600 hover:text-blue-700">
                    Back to sign in
                  </Link>
                </p>
              </form>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
