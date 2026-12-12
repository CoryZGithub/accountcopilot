import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "AccountCopilot | NimbusCloud support demo",
  description:
    "Explore a sample NimbusCloud account, ask support questions and see how AccountCopilot finds and checks each answer.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
