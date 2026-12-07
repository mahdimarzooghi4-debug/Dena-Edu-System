import type { Metadata } from "next";
import { InstituteTeamDirectoryPage, type TeamDirectorySearchParams } from "@/components/institute/team-directory-page";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پشتیبانان تحصیلی | دنا", robots: { index: false, follow: false } };

export default function Page({ searchParams }: { searchParams: TeamDirectorySearchParams }) {
  return <InstituteTeamDirectoryPage role="academic_supporter" searchParams={searchParams} />;
}
