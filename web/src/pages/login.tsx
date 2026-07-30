import Head from 'next/head';
import Link from 'next/link';
import LoginForm from '@/components/Forms/LoginForm';

export default function LoginPage() {
  return (
    <>
      <Head>
        <title>Sign In · Fleet Readiness</title>
      </Head>
      <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold text-gray-900">Fleet Readiness</h1>
            <p className="mt-2 text-sm text-gray-600">Sign in to manage your fleet</p>
          </div>

          <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
            <LoginForm />
          </div>

          <p className="mt-6 text-center text-sm text-gray-600">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="font-medium text-blue-600 hover:text-blue-700">
              Start a free trial
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
