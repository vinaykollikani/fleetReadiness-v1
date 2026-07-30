import { useState, type FormEvent } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import { authApi, ApiError } from '@/services/api';
import PasswordStrength, { scorePassword } from '@/components/PasswordStrength';

export default function ResetPasswordPage() {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const mutation = useMutation({
    mutationFn: () => authApi.resetPassword(token, password),
    onSuccess: () => {
      toast.success('Password updated. Please sign in.');
      router.replace('/login');
    },
  });

  const strength = scorePassword(password);
  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const canSubmit = Boolean(token) && strength.acceptable && !mismatch && confirmPassword.length > 0;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    mutation.mutate();
  };

  const errorMessage =
    mutation.error instanceof ApiError ? mutation.error.message : mutation.error ? 'Something went wrong. Please try again.' : null;

  return (
    <>
      <Head>
        <title>Set a New Password · Fleet Readiness</title>
      </Head>
      <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold text-gray-900">Fleet Readiness</h1>
            <p className="mt-2 text-sm text-gray-600">Choose a new password</p>
          </div>

          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
            {/* router.query is empty on the first render, so only complain once it's ready. */}
            {router.isReady && !token ? (
              <div className="text-center">
                <p className="font-semibold text-gray-900">This link is invalid</p>
                <p className="mt-2 text-sm text-gray-600">
                  The reset link is missing its token. Request a new one and try again.
                </p>
                <Link href="/forgot-password" className="mt-6 inline-block text-sm font-medium text-blue-600 hover:text-blue-700">
                  Request a new link
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                {errorMessage && (
                  <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    {errorMessage}
                    <p className="mt-2">
                      <Link href="/forgot-password" className="font-medium underline">
                        Request a new link
                      </Link>
                    </p>
                  </div>
                )}

                <div className="mb-4">
                  <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      disabled={mutation.isPending}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-400 hover:text-gray-600"
                    >
                      {showPassword ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                    </button>
                  </div>
                  <PasswordStrength password={password} />
                </div>

                <div className="mb-6">
                  <label htmlFor="confirmPassword" className="mb-1 block text-sm font-medium text-gray-700">
                    Confirm Password
                  </label>
                  <input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    disabled={mutation.isPending}
                    placeholder="••••••••"
                    className={`w-full rounded-lg border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 ${
                      mismatch ? 'border-status-down' : 'border-gray-300'
                    }`}
                  />
                  {mismatch && <p className="mt-1 text-xs text-status-down">Passwords don&apos;t match.</p>}
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit || mutation.isPending}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700 disabled:bg-blue-300"
                >
                  {mutation.isPending ? 'Updating…' : 'Reset Password'}
                </button>

                <p className="mt-4 text-center text-xs text-gray-500">
                  Resetting your password signs you out of every device.
                </p>
              </form>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
