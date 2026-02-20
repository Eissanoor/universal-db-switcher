import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Universal DB Switcher Dashboard',
  description: 'Database migration dashboard',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
