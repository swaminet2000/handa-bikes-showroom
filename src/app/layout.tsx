import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Handa Bikes Showroom — Service Bookings & Fleet Console',
  description:
    'Manage bike servicing bookings, live workshop status, owner reminders, and full vehicle history for Handa Bikes Showroom.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Outfit:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
