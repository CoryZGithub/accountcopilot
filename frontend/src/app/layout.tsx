import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "AccountCopilot | NimbusCloud support demo",
  description:
    "Explore a sample NimbusCloud account, ask support questions and see how AccountCopilot finds and checks each answer.",
};

// Apply the theme before the static export paints, even when storage is blocked.
const initialTheme = `
  (() => {
    let preference;
    try { preference = localStorage.getItem("accountcopilot.theme"); } catch {}
    const dark = preference === "dark" || (preference !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  })();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initialTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
