import LegalPage, { type LegalSection } from '@/components/public/LegalPage';

/**
 * Describes what the platform actually does today — the data the schema stores, the
 * sub-processors wired up in code, and the retention behaviour currently implemented.
 * Claims that aren't yet true (row-level security, self-serve data export) have been
 * removed rather than promised.
 *
 * Not legal advice: have counsel review before relying on this commercially.
 */
const SECTIONS: LegalSection[] = [
  {
    heading: 'Who We Are',
    body: 'Fleet Readiness Technologies Pvt. Ltd. ("we", "us") provides maintenance management software for organisations operating mixed equipment fleets. This policy explains what personal data we process, why, and what rights you have. It applies to the Fleet Readiness web application and API.',
  },
  {
    heading: 'Information We Collect',
    body: [
      'Account data: your name, work email, password (stored only as a bcrypt hash — we never see or store the plaintext), phone number if you provide one, your assigned role, and the organisation you belong to.',
      'Operational data you enter: assets, defect reports, maintenance cases, work orders, technician profiles and certifications, parts and inventory records, uploaded photographs, and documents such as manuals and service bulletins.',
      'Activity data: an immutable audit record of changes made in the platform — who changed what, when, the values before and after, and the originating IP address. These records cannot be edited or deleted by anyone, including us; the database itself enforces this, and it is what makes the compliance features trustworthy.',
      'Technical data: server logs containing request method, path, response status, timing, and a request identifier. Authorization headers, cookies, and request bodies are stripped before logs are written.',
    ],
  },
  {
    heading: 'How We Use Your Information',
    body: [
      'To provide the service: authenticating you, enforcing role-based permissions, keeping your organisation’s data separate from every other customer’s, and running the maintenance workflows you configure.',
      'To notify you: in-app notifications and emails about case and work order assignments, SLA status, low stock, and certification expiry. Account and security emails — password reset and welcome — cannot be switched off, as they are required to operate the account.',
      'To keep the service reliable and secure: error diagnostics, rate-limit and abuse enforcement, and debugging.',
      'We do not sell your data, do not use your operational data to train machine learning models, and do not serve advertising.',
    ],
  },
  {
    heading: 'Legal Basis for Processing',
    body: 'Where the GDPR or comparable law applies, we process personal data to perform our contract with your organisation, on the basis of legitimate interests (security, abuse prevention, service improvement), and to meet legal obligations. Where you are an employee of a customer organisation, that organisation is the data controller and we act as its processor.',
  },
  {
    heading: 'Data Storage and Security',
    body: [
      'Data is stored on Amazon Web Services infrastructure and encrypted at rest using the storage provider’s managed encryption. Traffic to the platform is encrypted in transit with TLS.',
      'Passwords are hashed with bcrypt. Sessions use short-lived access tokens paired with single-use refresh tokens; signing out revokes the token immediately rather than waiting for it to lapse, and resetting your password signs you out everywhere.',
      'Uploaded files are held in a private object store and served only through time-limited signed links. Each organisation’s records are scoped to that organisation, and every request is checked against the requester’s organisation before any data is returned.',
    ],
  },
  {
    heading: 'Third-Party Services',
    body: [
      'We share data with a small number of providers, each only to the extent needed to run the platform: Amazon Web Services (database and file storage), Resend (transactional email delivery — recipient address and message content), and Sentry (error diagnostics, configured to exclude request bodies, cookies, and authorization headers).',
      'We do not currently process payments. If we add a payment processor, card details will be handled entirely by that processor and never stored on our systems.',
      'We will update this list before adding any new sub-processor that handles personal data.',
    ],
  },
  {
    heading: 'Your Rights',
    body: [
      'Depending on where you live, you may have the right to access, correct, export, or delete your personal data, to object to or restrict processing, and to complain to a supervisory authority.',
      'Because your organisation controls its account, please contact your administrator first where possible. You can also email privacy@fleetreadiness.app and we will respond within 30 days. We may need to verify your identity before acting on a request.',
      'One limitation to be aware of: audit records are deliberately immutable, because their evidentiary value depends on it. Where a deletion request touches audit data, we will delete or anonymise the associated account record and explain what must be retained and why.',
    ],
  },
  {
    heading: 'Data Retention',
    body: 'We keep your data for as long as your organisation has an active account. After cancellation it is retained for 30 days so the account can be restored, then deleted on request. You may request earlier deletion at any time. Audit records may be kept longer where a legal or regulatory obligation requires it.',
  },
  {
    heading: 'International Transfers',
    body: 'Data may be processed in countries other than your own, including the United States. Where required, transfers are covered by Standard Contractual Clauses or another approved transfer mechanism.',
  },
  {
    heading: 'Cookies and Local Storage',
    body: 'We use no advertising or analytics cookies. The web application stores your session tokens and your last-used organisation identifier in your browser’s local storage so that you stay signed in. Clearing site data signs you out.',
  },
  {
    heading: 'Changes to This Policy',
    body: 'We will post changes on this page and update the date above. For material changes to how we handle personal data, we will notify account administrators by email at least 30 days before they take effect.',
  },
  {
    heading: 'Contact Us',
    body: 'Questions, requests, or complaints about this policy: privacy@fleetreadiness.app. For formal data protection requests, write to Fleet Readiness Technologies Pvt. Ltd., Koramangala, Bangalore — 560034, Karnataka, India.',
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      metaDescription="How Fleet Readiness collects, uses, stores, and protects your data."
      lastUpdated="29 July 2026"
      sections={SECTIONS}
    />
  );
}
