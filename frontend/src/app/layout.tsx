import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AccountCopilot — NimbusCloud Support & Trace Console",
  description:
    "Multi-tenant AI SaaS support assistant with Hybrid RAG citations, server-scoped account tools, human-in-the-loop write approvals, and live execution trace inspection.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full overflow-hidden bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
