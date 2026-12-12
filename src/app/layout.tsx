import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ThesisHub",
  description: "Thesis supervision and progress management for academic departments.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
