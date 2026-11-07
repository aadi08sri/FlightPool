import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { Nav } from "@/components/nav";
import { ToastProvider } from "@/components/toast";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });
const body = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: {
    default: "FlightPool — Airport rides, pooled intelligently",
    template: "%s · FlightPool",
  },
  description:
    "FlightPool matches riders landing on the same flight and heading to the same zone into shared airport rides — verified drivers, OTP pickup, pooled fares.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body className="antialiased">
        <ToastProvider>
          <Nav user={user} />
          <main className="min-h-[calc(100vh-4rem)]">{children}</main>
        </ToastProvider>
      </body>
    </html>
  );
}
