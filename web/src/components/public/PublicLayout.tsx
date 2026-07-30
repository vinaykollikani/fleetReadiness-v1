import { ReactNode } from 'react';
import Head from 'next/head';
import NavbarLight from './NavbarLight';
import FooterLight from './FooterLight';

interface PublicLayoutProps {
  children: ReactNode;
  title: string;
  description: string;
}

/**
 * Chrome for the light marketing pages (/about, /contact, /privacy, /terms, /signup).
 * The homepage runs the "Precision Dark" design and composes its own Navbar/Footer,
 * so it does not use this layout. Deliberately shares nothing with AppLayout — these
 * pages render for signed-out visitors and must never touch the auth store.
 */
export default function PublicLayout({ children, title, description }: PublicLayoutProps) {
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
      </Head>
      <div className="flex min-h-screen flex-col bg-white">
        <NavbarLight />
        <main className="flex-1">{children}</main>
        <FooterLight />
      </div>
    </>
  );
}
