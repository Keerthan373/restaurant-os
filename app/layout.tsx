import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Tableflow — Restaurant OS", description: "A simpler way to run your restaurant." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
