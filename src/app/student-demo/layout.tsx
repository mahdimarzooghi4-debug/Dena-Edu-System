import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PwaRegistration } from "@/components/pwa/registration";

export const metadata: Metadata = {
  manifest: "/student-demo-preview.webmanifest",
  applicationName: "دنا آزمایشی",
  robots: { index: false, follow: false },
};

export default function StudentDemoLayout({ children }: { children: ReactNode }) {
  return <><PwaRegistration />{children}</>;
}
