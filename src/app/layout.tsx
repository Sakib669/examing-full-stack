import type { ReactNode } from "react";
import "@/lib/env";

export const metadata = {
  title: "Examing",
  description: "Free Bangladeshi university admission and HSC past paper MCQs",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
