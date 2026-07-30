import LegalPage, { type LegalSection } from '@/components/public/LegalPage';

/**
 * Covers the 12 sections a B2B SaaS agreement needs. Commercial terms describe the
 * intended model; where a capability isn't live yet (billing), the text says so
 * rather than implying it is.
 *
 * Not legal advice: have counsel review before relying on this commercially.
 */
const SECTIONS: LegalSection[] = [
  {
    heading: 'Acceptance',
    body: 'By creating an account or using Fleet Readiness, you agree to these terms on behalf of yourself and the organisation you represent, and you confirm you have authority to bind that organisation. If you do not agree, do not use the service. We may update these terms and will give account administrators at least 30 days’ notice of material changes by email.',
  },
  {
    heading: 'Service Description',
    body: 'Fleet Readiness Technologies Pvt. Ltd. provides a hosted maintenance management platform for tracking assets, defects, maintenance cases, work orders, parts inventory, technician assignments, and compliance documentation. Features vary by plan. We may add, change, or retire individual features, but will not materially reduce the functionality of a paid plan during its term without notice and a pro-rata refund option.',
  },
  {
    heading: 'Account Responsibilities',
    body: [
      'You are responsible for the accuracy of your account information and for all activity under your credentials. Accounts are individual and may not be shared; each person needing access must have their own login so that the audit record remains meaningful.',
      'Administrators are responsible for granting appropriate roles and for removing access when someone leaves. Notify us immediately at security@fleetreadiness.app if you suspect unauthorised access.',
    ],
  },
  {
    heading: 'Acceptable Use',
    body: [
      'You may not use the service to store or transmit unlawful content, infringe intellectual property, or violate applicable export or sanctions law.',
      'You may not attempt to breach the isolation between customer organisations, probe or load-test the platform without written permission, circumvent rate limits or access controls, resell or sublicense access without a written agreement, or reverse engineer any part of the system.',
      'We may suspend an account that puts the platform, its data, or other customers at material risk. Where practical we will contact you first; where the risk is immediate we may suspend first and explain afterwards.',
    ],
  },
  {
    heading: 'Your Data',
    body: [
      'You retain all rights to the data your organisation enters. We claim no ownership over it and use it only to provide and support the service, as described in our Privacy Policy.',
      'You grant us the limited licence needed to host, process, transmit, and back up that data for those purposes.',
      'You are responsible for having the right to upload the data you enter, including any personal data about your employees or contractors.',
    ],
  },
  {
    heading: 'Service Availability',
    body: [
      'We target 99.9% monthly uptime for Professional and Enterprise plans, measured excluding scheduled maintenance announced at least 48 hours in advance. Starter plans are provided without an availability commitment.',
      'Where we fall short of a committed target in a billing month, Professional and Enterprise customers may request a service credit against the following month, up to 100% of that month’s fees. Service credits are the sole remedy for missed availability targets.',
    ],
  },
  {
    heading: 'Fees and Payment',
    body: [
      'Paid plans are billed in advance through our payment processor, either monthly or annually, and renew automatically until cancelled. Note that billing is not yet enabled: while the platform is in early access it is provided free of charge, and we will give at least 30 days’ notice before any charges begin.',
      'Once billing is live: fees are exclusive of taxes, which are added where applicable. You may cancel at any time and will retain access to the end of the paid period. Monthly fees are non-refundable; annual plans cancelled mid-term may be refunded pro rata at our discretion. We will give at least 60 days’ notice of a price increase.',
    ],
  },
  {
    heading: 'Term and Termination',
    body: [
      'These terms apply for as long as you hold an account. You may terminate at any time from your account settings or by contacting support.',
      'We may terminate or suspend for material breach of these terms, non-payment after written notice, or where required by law. We may also discontinue the service entirely on 90 days’ notice, with a pro-rata refund of prepaid fees.',
      'On termination, your data is retained for 30 days so the account can be restored, then deleted on request. Export your data before that window closes.',
    ],
  },
  {
    heading: 'Warranties and Disclaimers',
    body: 'We warrant that we will provide the service with reasonable skill and care. Otherwise the service is provided "as is", without implied warranties of merchantability, fitness for a particular purpose, or non-infringement. Fleet Readiness is a record-keeping and coordination tool: it does not replace your own regulatory obligations, inspection duties, or professional engineering judgement, and you remain responsible for the safety and airworthiness or roadworthiness of your equipment.',
  },
  {
    heading: 'Limitation of Liability',
    body: 'To the maximum extent permitted by law, neither party is liable for indirect, incidental, special, or consequential damages, or for lost profits, revenue, or data. Our aggregate liability for any claim is limited to the fees you paid in the twelve months preceding the event giving rise to it, or ₹10,000 where no fees have been paid. Nothing here limits liability for death or personal injury caused by negligence, fraud, or any liability that cannot lawfully be limited.',
  },
  {
    heading: 'Changes to These Terms',
    body: 'We will post revisions on this page and update the date above. Material changes are notified to account administrators by email at least 30 days in advance. Continued use after a change takes effect constitutes acceptance; if you do not accept, you may terminate and receive a pro-rata refund of any prepaid fees.',
  },
  {
    heading: 'Governing Law and Contact',
    body: 'These terms are governed by the laws of India, and the courts of Bangalore, Karnataka have exclusive jurisdiction over any dispute. Enterprise customers may negotiate an alternative governing law and venue in their order form. Legal notices: legal@fleetreadiness.app, or Fleet Readiness Technologies Pvt. Ltd., Koramangala, Bangalore — 560034, Karnataka, India.',
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      metaDescription="The terms that govern your use of the Fleet Readiness platform."
      lastUpdated="29 July 2026"
      sections={SECTIONS}
    />
  );
}
