import Link from "next/link";

export function SupportThreadHistoryLinks({ href, olderCursor, viewingOlder }: {
  href: string; olderCursor: string | null; viewingOlder: boolean;
}) {
  if (!olderCursor && !viewingOlder) return null;
  const [path, existing] = href.split("?");
  const olderQuery = new URLSearchParams(existing);
  if (olderCursor) olderQuery.set("before", olderCursor);
  return <nav aria-label="صفحه‌های گفت‌وگوی تیکت" className="flex flex-wrap gap-4 text-sm font-bold text-dena-brand">
    {viewingOlder && <Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" href={href}>بازگشت به آخرین پیام‌ها</Link>}
    {olderCursor && <Link className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
      href={path + "?" + olderQuery.toString()}>مشاهدهٔ پیام‌های قدیمی‌تر</Link>}
  </nav>;
}
