import Link from "next/link";
import { ServiceProviderContractForm } from "../../../../components/institute/service-provider-contract-form";
import { getServiceContractOptions } from "../../../../server/institute/provider-service-contract";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { InstituteServiceForm } from "../../../../components/institute/service-form";
import { getServerAccessContext } from "../../../../server/access/actor";
import { getInstituteServiceById } from "../../../../server/institute/services";
import { getInstituteScopes } from "../../../../server/institute/scopes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ویرایش خدمت | پنل مؤسسه", robots: { index: false, follow: false } };
type Props = { params: Promise<{ serviceId: string }> };

export default async function EditInstituteServicePage({ params }: Props) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "institute")) notFound();
  const { serviceId } = await params;
  if (!z.uuid().safeParse(serviceId).success) notFound();
  const [service, institutes] = await Promise.all([
    getInstituteServiceById(actor.userId, serviceId), getInstituteScopes(actor.userId),
  ]);
  if (!service || !institutes.length) notFound();
  const options=await getServiceContractOptions(actor.userId,serviceId);
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">ویرایش خدمت</h1>
      <Link href="/institute/services" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به خدمات</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <p className="text-sm font-bold text-dena-brand">{service.instituteName}</p>
    <InstituteServiceForm institutes={institutes} service={service} />
    <ServiceProviderContractForm serviceId={serviceId} options={options}/>
  </div>
  </main>;
}
