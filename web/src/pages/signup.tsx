import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { CheckCircleIcon, CheckIcon } from '@heroicons/react/24/outline';
import PublicLayout from '@/components/public/PublicLayout';
import PasswordStrength, { scorePassword } from '@/components/PasswordStrength';
import { fadeUp, viewportOnce } from '@/components/public/animations';
import { authApi, ApiError } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

const INCLUDED = [
  'Full access to every Professional feature',
  'Unlimited defects, cases, and work orders',
  'CSV import for your existing asset list',
  'Audit log and one-click compliance export',
  'Email support from a real operations engineer',
];

const TRUST_POINTS = ['No credit card required', 'Setup in under 10 minutes', 'Cancel anytime'];

interface FormValues {
  orgName: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const EMPTY_FORM: FormValues = {
  orgName: '',
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  confirmPassword: '',
};

type FormErrors = Partial<Record<keyof FormValues, string>>;

/** Mirrors the backend's slugify() so the preview matches what will actually be created. */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {};

  if (!values.orgName.trim()) {
    errors.orgName = 'Please enter your organization name.';
  } else if (slugify(values.orgName).length < 3) {
    errors.orgName = 'Please use at least 3 letters or numbers.';
  }

  if (!values.firstName.trim()) errors.firstName = 'Please enter your first name.';
  if (!values.lastName.trim()) errors.lastName = 'Please enter your last name.';

  if (!values.email.trim()) {
    errors.email = 'Please enter your work email.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!scorePassword(values.password).acceptable) {
    errors.password = 'Password must be at least 8 characters.';
  }
  if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords don’t match.';
  }

  return errors;
}

const FIELD_BASE =
  'mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/40';

function TrialForm() {
  const router = useRouter();
  const setSession = useAuthStore((state) => state.setSession);

  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [createdOrgSlug, setCreatedOrgSlug] = useState<string | null>(null);

  const slugPreview = useMemo(() => slugify(values.orgName), [values.orgName]);

  const signupMutation = useMutation({
    mutationFn: () =>
      authApi.signup({
        orgName: values.orgName.trim(),
        orgSlug: slugPreview,
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        password: values.password,
      }),
    onSuccess: (data) => {
      setCreatedOrgSlug(data.organization.slug);
      setSession(data.user, data.accessToken, data.refreshToken);
      // Brief confirmation so the org identifier registers before the dashboard loads —
      // it's needed at every future sign-in.
      window.setTimeout(() => router.push('/dashboard'), 1200);
    },
  });

  const update = (field: keyof FormValues) => (value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    signupMutation.mutate();
  };

  if (createdOrgSlug) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
        <CheckCircleIcon className="mx-auto h-14 w-14 text-status-ready" aria-hidden="true" />
        <p className="mt-5 text-xl font-semibold text-gray-900">You&apos;re all set.</p>
        <p className="mt-2 text-base text-gray-600">
          Your organization identifier is{' '}
          <span className="font-mono font-medium text-gray-900">{createdOrgSlug}</span> — you&apos;ll need it to sign in.
        </p>
        <p className="mt-4 text-sm text-gray-500">Taking you to your dashboard…</p>
      </div>
    );
  }

  const conflictError = signupMutation.error instanceof ApiError && signupMutation.error.status === 409;
  const errorMessage =
    signupMutation.error instanceof ApiError
      ? signupMutation.error.message
      : signupMutation.error
        ? 'Something went wrong. Please try again.'
        : null;

  const borderFor = (field: keyof FormValues) => (errors[field] ? 'border-status-down' : 'border-gray-300');

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-xl border border-gray-200 bg-white p-8">
      <h2 className="text-2xl font-semibold text-gray-900">Start your free trial</h2>
      <p className="mt-2 text-base text-gray-600">14 days of Professional. No credit card required.</p>

      {errorMessage && (
        <div role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
          {conflictError && (
            <p className="mt-1">Try adding a location or suffix, e.g. <span className="font-mono">{slugPreview}-uk</span>.</p>
          )}
        </div>
      )}

      <div className="mt-8 space-y-5">
        <div>
          <label htmlFor="orgName" className="text-sm font-medium text-gray-700">
            Organization Name
          </label>
          <input
            id="orgName"
            type="text"
            autoComplete="organization"
            value={values.orgName}
            onChange={(event) => update('orgName')(event.target.value)}
            aria-invalid={Boolean(errors.orgName)}
            className={`${FIELD_BASE} ${borderFor('orgName')}`}
          />
          {errors.orgName ? (
            <p className="mt-1.5 text-sm text-status-down">{errors.orgName}</p>
          ) : slugPreview ? (
            <p className="mt-1.5 text-sm text-gray-500">
              Your organization identifier: <span className="font-mono text-gray-900">{slugPreview}</span>
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="firstName" className="text-sm font-medium text-gray-700">
              First Name
            </label>
            <input
              id="firstName"
              type="text"
              autoComplete="given-name"
              value={values.firstName}
              onChange={(event) => update('firstName')(event.target.value)}
              aria-invalid={Boolean(errors.firstName)}
              className={`${FIELD_BASE} ${borderFor('firstName')}`}
            />
            {errors.firstName ? <p className="mt-1.5 text-sm text-status-down">{errors.firstName}</p> : null}
          </div>

          <div>
            <label htmlFor="lastName" className="text-sm font-medium text-gray-700">
              Last Name
            </label>
            <input
              id="lastName"
              type="text"
              autoComplete="family-name"
              value={values.lastName}
              onChange={(event) => update('lastName')(event.target.value)}
              aria-invalid={Boolean(errors.lastName)}
              className={`${FIELD_BASE} ${borderFor('lastName')}`}
            />
            {errors.lastName ? <p className="mt-1.5 text-sm text-status-down">{errors.lastName}</p> : null}
          </div>
        </div>

        <div>
          <label htmlFor="email" className="text-sm font-medium text-gray-700">
            Work Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={values.email}
            onChange={(event) => update('email')(event.target.value)}
            aria-invalid={Boolean(errors.email)}
            className={`${FIELD_BASE} ${borderFor('email')}`}
          />
          {errors.email ? <p className="mt-1.5 text-sm text-status-down">{errors.email}</p> : null}
        </div>

        <div>
          <label htmlFor="password" className="text-sm font-medium text-gray-700">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => update('password')(event.target.value)}
            aria-invalid={Boolean(errors.password)}
            className={`${FIELD_BASE} ${borderFor('password')}`}
          />
          <PasswordStrength password={values.password} />
          {errors.password ? <p className="mt-1.5 text-sm text-status-down">{errors.password}</p> : null}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="text-sm font-medium text-gray-700">
            Confirm Password
          </label>
          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={(event) => update('confirmPassword')(event.target.value)}
            aria-invalid={Boolean(errors.confirmPassword)}
            className={`${FIELD_BASE} ${borderFor('confirmPassword')}`}
          />
          {errors.confirmPassword ? <p className="mt-1.5 text-sm text-status-down">{errors.confirmPassword}</p> : null}
        </div>
      </div>

      <button
        type="submit"
        disabled={signupMutation.isPending}
        className="mt-8 w-full rounded-lg bg-brand-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {signupMutation.isPending ? 'Creating your account…' : 'Create Account'}
      </button>

      <p className="mt-4 text-center text-xs text-gray-500">
        By signing up, you agree to our{' '}
        <Link href="/terms" className="underline hover:text-gray-700">
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/privacy" className="underline hover:text-gray-700">
          Privacy Policy
        </Link>
        .
      </p>

      <p className="mt-4 text-center text-sm text-gray-500">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-brand-primary hover:text-blue-700">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export default function SignupPage() {
  return (
    <PublicLayout
      title="Start Your Free Trial · Fleet Readiness"
      description="Start a 14-day free trial of Fleet Readiness. Full access to every Professional feature. No credit card required."
    >
      <section className="bg-gray-50 py-16 sm:py-24">
        <div className="mx-auto grid max-w-5xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
          <motion.div variants={fadeUp} initial="hidden" animate="visible">
            <TrialForm />
          </motion.div>

          <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={viewportOnce} className="lg:pt-4">
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-gray-900 sm:text-[40px]">
              Get your fleet under control in an afternoon.
            </h1>
            <p className="mt-5 text-lg text-gray-600">
              Replace spreadsheets and message threads with one system of record.
            </p>

            <ul className="mt-8 space-y-4">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50">
                    <CheckIcon className="h-4 w-4 text-status-ready" aria-hidden="true" />
                  </span>
                  <span className="text-base text-gray-600">{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-10 rounded-xl border border-gray-200 bg-white p-6">
              <p className="text-base leading-relaxed text-gray-600">
                &ldquo;We cut our mean time to repair by 34% in the first quarter. The SLA tracking alone was worth
                switching from spreadsheets.&rdquo;
              </p>
              <div className="mt-4 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-600">
                  JO
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900">James Okafor</p>
                  <p className="text-sm text-gray-500">Fleet Operations Director · AeroCorp Ltd</p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-500">
              {TRUST_POINTS.map((point) => (
                <span key={point}>✓ {point}</span>
              ))}
            </div>
          </motion.div>
        </div>
      </section>
    </PublicLayout>
  );
}
