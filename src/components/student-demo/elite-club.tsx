import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { buttonClassName } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";

type Props = { path: string[] };

const categories = [
  { slug: "teaching", title: "حمایت تدریس", description: "فرصت مشارکت به‌عنوان پشتیبان تحصیلی در مدارس و مؤسسه‌های همکار.", active: true },
  { slug: "education", title: "حمایت آموزشی", description: "فرصت‌های یادگیری و رشد آموزشی ویژهٔ اعضای باشگاه.", active: true },
  { slug: "business", title: "حمایت کسب‌وکار", description: "فرصت‌ها و حمایت‌های مرتبط با مسیرهای کسب‌وکار.", active: false },
  { slug: "welfare", title: "حمایت رفاهی", description: "خدمات و حمایت‌های رفاهی تعریف‌شده برای اعضای باشگاه.", active: true },
] as const;

const demoBanner = <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold leading-7 text-amber-900">پیش‌نمایش فیگما · اطلاعات و وضعیت‌ها نمایشی‌اند؛ چیزی در پروندهٔ واقعی ثبت نمی‌شود.</div>;

function ClubHome() {
  const pillars = [
    { number: "۰۱", title: "رشد آموزشی", text: "فرصت‌های یادگیری و تقویت مهارت‌های درسی برای اعضای باشگاه.", tone: "bg-indigo-100 text-indigo-700", icon: "✦" },
    { number: "۰۲", title: "همراهی در تدریس", text: "آشنایی با مسیرهای مشارکت آموزشی در مدارس و مؤسسه‌های همکار.", tone: "bg-cyan-100 text-cyan-700", icon: "◉" },
    { number: "۰۳", title: "حمایت رفاهی", text: "دسترسی به حمایت‌هایی که در چارچوب باشگاه تعریف و اعلام می‌شوند.", tone: "bg-emerald-100 text-emerald-700", icon: "♡" },
  ];

  return (
    <div dir="rtl" className="space-y-6 text-right md:space-y-8">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-l from-[#21166f] via-[#4938c8] to-[#6251ed] px-5 py-6 text-white shadow-[0_18px_45px_-24px_rgba(69,54,200,.62)] md:px-8 md:py-8">
        <div aria-hidden="true" className="absolute -left-12 -top-20 -z-10 size-56 rounded-full border-[34px] border-white/5" />
        <div aria-hidden="true" className="absolute bottom-[-76px] left-[34%] -z-10 size-48 rounded-full bg-cyan-300/10 blur-2xl" />
        <div className="relative grid gap-7 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-indigo-50">
              <span className="size-1.5 rounded-full bg-emerald-300" />
              فرصت برای رشد استعدادها
            </span>
            <h2 className="mt-4 text-2xl font-extrabold leading-relaxed md:text-[32px]">باشگاه نخبگان دنا</h2>
            <p className="mt-1 text-sm leading-7 text-indigo-100 md:text-base">مسیرهای آموزشی، حمایتی و مشارکتی را بشناس و برای عضویت در باشگاه اقدام کن.</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href="/student-demo/elite-club/registration" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-5 text-sm font-extrabold text-[#3729a8] shadow-sm transition hover:bg-indigo-50">
                شروع فرایند عضویت
              </Link>
              <Link href="/student-demo/courses" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-bold text-white transition hover:bg-white/15">
                دیدن دوره‌های من
              </Link>
            </div>
          </div>
          <div className="rounded-[22px] border border-white/15 bg-white/10 p-5 text-right backdrop-blur-sm">
            <p className="text-sm font-bold text-indigo-100">فرایند عضویت</p>
            <ol className="mt-4 space-y-3">
              {["ثبت درخواست عضویت", "پاسخ به پرسش‌های ارزیابی", "پیگیری نتیجهٔ بررسی"].map((step, index) => (
                <li key={step} className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/15 text-xs font-extrabold">{(index + 1).toLocaleString("fa-IR")}</span>
                  <span className="text-sm font-semibold text-white">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <p className="text-xs font-semibold text-dena-muted">حوزه‌های باشگاه</p>
          <h3 className="mt-1 text-xl font-extrabold text-dena-deep">فرصت‌هایی برای رشد و مشارکت</h3>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {pillars.map((item) => (
            <Card key={item.number} className="space-y-4 rounded-[22px] border-dena-border p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg md:p-6">
              <div className="flex items-center justify-between">
                <span className={"grid size-12 place-items-center rounded-2xl text-xl font-bold " + item.tone} aria-hidden="true">{item.icon}</span>
                <span className="text-xs font-bold text-dena-muted">{item.number}</span>
              </div>
              <div>
                <h4 className="font-extrabold text-dena-deep">{item.title}</h4>
                <p className="mt-2 text-sm leading-7 text-dena-muted">{item.text}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <Card className="flex flex-col items-start justify-between gap-4 rounded-[24px] border-dena-brand/15 bg-dena-lavender/60 p-5 sm:flex-row sm:items-center md:p-6">
        <div>
          <p className="text-xs font-bold text-dena-brand">هنوز عضو باشگاه نیستی</p>
          <h3 className="mt-1 font-extrabold text-dena-deep">برای شروع، درخواست عضویتت را ثبت کن</h3>
          <p className="mt-1 text-sm leading-6 text-dena-muted">ارزیابی و وضعیت‌های این صفحه نمایشی هستند و در حساب واقعی ذخیره نمی‌شوند.</p>
        </div>
        <Link href="/student-demo/elite-club/registration" className={buttonClassName() + " inline-flex min-h-11 shrink-0 items-center justify-center px-5"}>ثبت‌نام در باشگاه</Link>
      </Card>
    </div>
  );
}

function MemberHome() {
  const iconByCategory: Record<(typeof categories)[number]["slug"], string> = {
    teaching: "/icons/elite-club/presentation.svg",
    education: "/icons/elite-club/book-open.svg",
    business: "/icons/elite-club/briefcase.svg",
    welfare: "/icons/elite-club/heart.svg",
  };

  return (
    <div dir="rtl" className="space-y-6 text-right md:space-y-8">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-l from-[#21166f] via-[#4938c8] to-[#6251ed] px-5 py-6 text-white shadow-[0_18px_45px_-24px_rgba(69,54,200,.62)] md:px-8 md:py-8">
        <div aria-hidden="true" className="absolute -left-12 -top-20 -z-10 size-52 rounded-full border-[30px] border-white/5" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-indigo-50">
              <span className="size-1.5 rounded-full bg-emerald-300" />
              وضعیت نمونهٔ عضویت
            </span>
            <h2 className="mt-4 text-2xl font-extrabold md:text-[30px]">باشگاه نخبگان</h2>
            <p className="mt-1 text-sm leading-7 text-indigo-100">فرصت‌های قابل دسترس و مسیرهای حمایتی را دنبال کن.</p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-extrabold text-emerald-700">
            <span className="size-2 rounded-full bg-emerald-500" />
            عضو باشگاه · نمونه
          </span>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="club-supports">
        <div>
          <p className="text-xs font-semibold text-dena-muted">فرصت‌ها و حمایت‌ها</p>
          <SectionHeading id="club-supports">حوزه‌های باشگاه</SectionHeading>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {categories.map((item) => (
            <Card key={item.slug} className="flex h-full flex-col gap-4 rounded-[22px] border-dena-border p-5 transition duration-200 hover:-translate-y-0.5 hover:border-dena-brand/30 hover:shadow-lg md:p-6">
              <div className="flex items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-dena-lavender">
                  <img src={iconByCategory[item.slug]} width={24} height={24} alt="" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-extrabold text-dena-deep">{item.title}</h3>
                    <span className={"rounded-full px-3 py-1.5 text-[11px] font-bold " + (item.active ? "bg-emerald-50 text-emerald-700" : "bg-dena-bg text-dena-muted")}>
                      {item.active ? "فرصت فعال · نمونه" : "در حال تعریف"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-7 text-dena-muted">{item.description}</p>
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between gap-3 border-t border-dena-border pt-4">
                <span className="text-xs text-dena-muted">{item.active ? "مشاهدهٔ جزئیات و مسیر اقدام" : "هنوز فرصتی برای نمایش نیست"}</span>
                <Link href={"/student-demo/elite-club/" + item.slug} className="shrink-0 text-sm font-bold text-dena-brand hover:underline">
                  {item.active ? "مشاهده فرصت‌ها" : "مشاهده"}
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <Card className="flex flex-col items-start justify-between gap-4 rounded-[22px] border-dena-border bg-white p-5 sm:flex-row sm:items-center md:p-6">
        <div>
          <p className="text-xs font-semibold text-dena-muted">یادگیری را ادامه بده</p>
          <h3 className="mt-1 font-extrabold text-dena-deep">دوره‌های فعال خودت را دنبال کن</h3>
        </div>
        <Link href="/student-demo/courses" className={buttonClassName("outline") + " inline-flex min-h-10 items-center justify-center px-4"}>رفتن به دوره‌های من</Link>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link href="/student-demo/elite-club" className="text-xs font-semibold text-dena-muted hover:text-dena-brand">نمایش حالت ثبت‌نام‌نشده</Link>
      </div>
    </div>
  );
}

function Registration() {
 return <div className="mx-auto max-w-3xl space-y-5"><Card className="space-y-5 rounded-[22px] p-6 md:p-8"><p className="text-sm font-bold text-dena-brand">باشگاه نخبگان</p><h2 className="text-2xl font-extrabold text-dena-deep">ثبت‌نام در باشگاه نخبگان</h2><p className="text-sm leading-8 text-dena-muted">باشگاه نخبگان دنا فضایی برای رشد استعدادها، ارتباط و هم‌افزایی و شکل‌گیری فرصت‌های تازه است.</p><div className="rounded-2xl bg-dena-lavender p-5"><h3 className="font-bold text-dena-deep">پیش از ثبت‌نام</h3><p className="mt-2 text-sm leading-7 text-dena-muted">ثبت‌نام، آغاز فرایند ارزیابی عضویت در باشگاه است. لطفاً برای پاسخ به سؤال‌های ارزیابی صبور و دقیق باشید.</p></div><div className="flex flex-wrap gap-3"><Link href="/student-demo/elite-club" className={buttonClassName("outline")}>انصراف</Link><Link href="/student-demo/elite-club/registration/confirmation" className={buttonClassName()}>ثبت‌نام و ادامه</Link></div></Card></div>;
}

function EvalPage({ step }: { step: string }) {
 const questions=[
  "معرفی کوتاهی از خود و علاقه‌مندی‌هایتان بنویسید.",
  "به نظر شما چه مسئله‌ای در مدرسه یا جامعه نیاز به راه‌حل دارد؟",
  "فکر می‌کنید خلاقیت و کارآفرینی چگونه می‌تواند در بهبود مسیر تحصیلی شما مؤثر باشد؟",
  "در یک فعالیت گروهی، چه نقشی می‌توانید بر عهده بگیرید؟",
  "برای توسعه استعدادهای خود چه برنامه‌ای دارید؟",
  "چرا علاقه‌مند به عضویت در باشگاه نخبگان هستید؟",
 ];
 const questionMatch=step.match(/^question\/([1-6])$/);
 const questionNumber=questionMatch?Number(questionMatch[1]):0;
 const questionHref=(n:number)=>`/student-demo/elite-club/evaluation/question/${n}`;
 const panel=(title:string,description:string,children?:React.ReactNode)=><div className="mx-auto max-w-3xl space-y-4"><Card className="space-y-4 rounded-2xl p-4 md:rounded-[22px] md:p-8"><p className="text-sm font-bold text-dena-brand">باشگاه نخبگان</p><h2 className="text-lg font-extrabold text-dena-deep md:text-2xl">{title}</h2><p className="text-sm leading-7 text-dena-muted">{description}</p>{children}</Card></div>;
 if(step===""||step==="intro") return panel("ارزیابی باشگاه نخبگان","این ارزیابی بخشی از فرایند عضویت در باشگاه نخبگان است. به سوالات با دقت و تمرکز پاسخ دهید.",<><div className="grid gap-3 sm:grid-cols-3">{["نگاه بنیادی‌شناسه","ارتباط و هم‌افزایی","رشد استعدادها"].map((x,i)=><div key={x} className="rounded-xl bg-dena-lavender p-3 text-right"><span className="text-xs font-bold text-dena-brand">۰{i+1}</span><p className="mt-2 text-sm font-semibold text-dena-deep">{x}</p></div>)}</div><DemoClubNotice/><Link href={questionHref(1)} className={buttonClassName()+" w-full"}>شروع ارزیابی</Link></>);
 if(questionNumber>=1&&questionNumber<=6){
  const progress=questionNumber/6*100;
  return panel("ارزیابی باشگاه نخبگان",`مرحله ${questionNumber.toLocaleString("fa-IR")} از ۶`,<><div className="h-2 overflow-hidden rounded-full bg-dena-lavender"><div className="h-full rounded-full bg-dena-brand" style={{width:`${progress}%`}}/></div><label className="block space-y-2 text-right"><span className="text-sm font-semibold text-dena-deep">سؤال {questionNumber.toLocaleString("fa-IR")}: {questions[questionNumber-1]}</span><span className="block text-xs leading-6 text-dena-muted">پاسخ خود را به صورت تشریحی و خلاصه در کادر زیر بنویسید.</span><textarea rows={5} placeholder="پاسخ خود را اینجا بنویسید..." className="w-full resize-y rounded-xl border border-dena-border bg-white p-3 text-sm leading-7 outline-none focus:border-dena-brand"/></label><div className="flex flex-row-reverse gap-3">{questionNumber<6?<Link href={questionHref(questionNumber+1)} className={buttonClassName()+" flex-1"}>بعدی</Link>:<Link href="/student-demo/elite-club/evaluation/review" className={buttonClassName()+" flex-1"}>مرور پاسخ‌ها</Link>}{questionNumber>1&&<Link href={questionHref(questionNumber-1)} className={buttonClassName("outline")+" flex-1"}>قبلی</Link>}</div><DemoClubNotice/></>);
 }
 if(step==="review") return panel("مرور پاسخ‌ها","پاسخ‌های ثبت‌شده را مرور کرده و در صورت نیاز ویرایش کنید.",<><div className="space-y-3">{questions.map((q,i)=><div key={q} className="rounded-xl border border-dena-border p-3 text-right"><div className="flex items-center justify-between gap-2"><Link href={questionHref(i+1)} className="text-xs font-bold text-dena-brand">ویرایش پاسخ</Link><h3 className="text-sm font-bold text-dena-deep">سؤال {i+1} ارزیابی عضویت</h3></div><p className="mt-2 text-xs leading-6 text-dena-muted">پاسخ داده‌شده به این سؤال به صورت خلاصه در اینجا قرار می‌گیرد...</p></div>)}</div><Link href="/student-demo/elite-club/evaluation/confirm-submit" className={buttonClassName()+" w-full"}>ثبت نهایی ارزیابی</Link><DemoClubNotice/></>);
 if(step==="confirm-submit") return panel("ثبت نهایی ارزیابی","پس از ثبت، ارزیابی برای بررسی ارسال می‌شود. در این پیش‌نمایش پاسخ‌ها به پرونده‌ای ارسال نمی‌شوند.",<div className="flex gap-3"><Link href="/student-demo/elite-club/evaluation/review" className={buttonClassName("outline")+" flex-1"}>بازگشت</Link><Link href="/student-demo/elite-club/evaluation/submitted" className={buttonClassName()+" flex-1"}>تأیید و ثبت</Link></div>);
 if(step==="submitted") return panel("ارزیابی شما ثبت شد","نتیجه پس از تکمیل فرایند ارزیابی در همین بخش نمایش داده می‌شود. از شکیبایی شما سپاسگزاریم.",<Link href="/student-demo/elite-club/evaluation/pending" className={buttonClassName()+" w-full"}>ادامه</Link>);
 if(step==="pending") return panel("در حال ارزیابی","ارزیابی شما ثبت شده است. پس از تکمیل فرایند ارزیابی، نتیجه در همین بخش نمایش داده می‌شود.",<div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-right text-sm text-amber-900">در حال بررسی وضعیت عضویت</div>);
 if(step==="completed") return panel("ارزیابی تکمیل شد","فرایند ارزیابی شما به پایان رسیده است. نتیجه در بخش زیر قابل مشاهده است.",<Link href="/student-demo/elite-club/evaluation/result" className={buttonClassName()+" w-full"}>مشاهده نتیجه</Link>);
 if(step==="result") return panel("نتیجه ارزیابی باشگاه نخبگان","نتیجه ارزیابی شما مشخص شده است.",<><div className="rounded-xl bg-dena-lavender p-4 text-right"><p className="text-xs text-dena-muted">وضعیت عضویت</p><p className="mt-2 text-sm font-bold text-dena-deep">نتیجه از سیستم دریافت می‌شود (نمونه نمایشی)</p></div><p className="text-xs leading-6 text-dena-muted">در صورت داشتن سؤال، از طریق پشتیبانی آنلاین با ما در ارتباط باشید.</p><Link href="/student-demo/elite-club" className={buttonClassName()+" w-full"}>بازگشت به باشگاه نخبگان</Link><DemoClubNotice/></>);
 return notFound();
}

function DemoClubNotice(){return <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">این ارزیابی فقط برای پیش‌نمایش رابط است؛ پاسخ‌ها ذخیره یا برای عضویت واقعی ارسال نمی‌شوند.</p>}

function TeachingOpportunityList() {
  return (
    <div dir="rtl" className="space-y-5">
      <nav aria-label="مسیر صفحه" className="flex items-center gap-2 text-[13px]">
        <span className="font-medium text-dena-brand">حمایت تدریس</span>
        <span aria-hidden="true" className="text-dena-muted">←</span>
        <Link href="/student-demo/elite-club/member" className="text-dena-muted hover:text-dena-brand">باشگاه نخبگان</Link>
      </nav>
      <header className="space-y-1.5 text-right">
        <h2 className="text-xl font-bold leading-8 text-[#221c38] md:text-2xl">فرصت‌های پشتیبانی تحصیلی</h2>
        <p className="text-[13px] leading-6 text-[#6c6682]">فرصت‌های فعال همکاری آموزشی در این بخش نمایش داده می‌شوند.</p>
      </header>
      <Card className="rounded-none border-[#e5e1ed] p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="shrink-0 rounded-full bg-[#e6f4ea] px-2.5 py-1 text-xs font-semibold text-[#027a48]">فرصت فعال</span>
          <h3 className="text-right text-base font-bold text-[#221c38]">پشتیبان تحصیلی ریاضی</h3>
        </div>
        <div className="mt-3 space-y-2 text-[13px] text-[#6c6682]">
          <p className="flex items-center justify-start gap-1.5">
            <span>آموزشگاه البرز</span>
            <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0" fill="none">
              <path d="M16.25 8.33c0 4.17-6.25 9.17-6.25 9.17S3.75 12.5 3.75 8.33a6.25 6.25 0 1 1 12.5 0Z" stroke="currentColor" strokeWidth="1.7"/>
              <circle cx="10" cy="8.25" r="2" stroke="currentColor" strokeWidth="1.7"/>
            </svg>
          </p>
          <p className="flex items-center justify-start gap-1.5">
            <span>درس: ریاضی دهم</span>
            <img src="/icons/elite-club/book-open.svg" width={16} height={16} alt="" />
          </p>
        </div>
        <div className="my-3 border-t border-[#e5e1ed]" />
        <Link href="/student-demo/elite-club/teaching/opportunity" className="inline-flex items-center gap-1 text-sm font-semibold text-[#5b4ce2] hover:underline">
          <span aria-hidden="true">←</span>
          مشاهده جزئیات
        </Link>
      </Card>
      <div className="flex items-center gap-2 rounded-xl bg-[#f1eef8] p-4 text-[12px] leading-5 text-[#6c6682]">
        <p className="flex-1 text-right">سایر فرصت‌ها پس از انتشار نمایش داده می‌شوند.</p>
        <img src="/icons/elite-club/info.svg" width={16} height={16} alt="" />
      </div>
    </div>
  );
}

function TeachingOpportunityDetail() {
  const fields: { label: string; value: string; strong?: boolean; body?: boolean }[] = [
    { label: "عنوان فرصت همکاری", value: "پشتیبان تحصیلی ریاضی دهم", strong: true },
    { label: "آموزشگاه همکار", value: "آموزشگاه البرز" },
    { label: "حوزه آموزشی", value: "پایه دهم دوره دوم متوسطه" },
    { label: "توضیحات فرصت", value: "این فرصت برای اعضای باشگاه نخبگان جهت فعالیت به‌عنوان پشتیبان تحصیلی در آموزشگاه البرز تعریف شده است.", body: true },
    { label: "شرایط همکاری", value: "شرایط همکاری در صورت تعریف توسط آموزشگاه در این بخش نمایش داده می‌شود.", body: true },
  ];

  return (
    <div dir="rtl" className="space-y-4">
      <div dir="ltr" className="flex items-center justify-between gap-3">
        <span className="shrink-0 rounded-full bg-[#e6f4ea] px-2.5 py-1 text-xs font-semibold text-[#027a48]">فرصت فعال</span>
        <Link href="/student-demo/elite-club/teaching" dir="rtl" className="inline-flex items-center gap-2 text-lg font-bold text-[#221c38] hover:text-dena-brand">
          جزئیات فرصت
          <span aria-hidden="true">←</span>
        </Link>
      </div>
      <Card className="rounded-none border-[#e5e1ed] p-[18px]">
        <div className="space-y-4">
          {fields.map((field, index) => (
            <div key={field.label} className={index < fields.length - 1 ? "border-b border-[#e5e1ed] pb-4" : ""}>
              <p className="text-xs leading-5 text-[#6c6682]">{field.label}</p>
              <p className={`mt-1 text-right leading-6 text-[#221c38] ${field.body ? "text-[13px]" : field.strong ? "text-lg font-bold" : "text-[15px] font-semibold"}`}>
                {field.value}
              </p>
            </div>
          ))}
        </div>
      </Card>
      <div className="flex flex-col items-center gap-2.5">
        <Link href="/student-demo/elite-club/teaching/interest-submitted" className={`${buttonClassName()} flex h-12 w-full items-center justify-center rounded-xl text-base font-bold md:max-w-sm`}>
          اعلام علاقه‌مندی
        </Link>
        <p className="text-center text-xs leading-5 text-[#6c6682]">اعلام علاقه‌مندی به معنای تأیید همکاری نیست.</p>
      </div>
    </div>
  );
}

function Opportunities({ category, detail }: {category:string;detail:boolean}) {
 const item=categories.find(x=>x.slug===category);
 if(!item) return null;
 if (category === "teaching") return detail ? <TeachingOpportunityDetail /> : <TeachingOpportunityList />;
 const active=category!=="business";
 const title=category==="teaching"?"پشتیبان تحصیلی ریاضی":category==="education"?"کارگاه مهارت‌های یادگیری":category==="welfare"?"بستهٔ خدمات رفاهی":"فرصت کسب‌وکار دانش‌آموزی";
 return detail?<div className="space-y-5"><Link href={`/student-demo/elite-club/${category}`} className="text-sm font-bold text-dena-brand">بازگشت به فرصت‌ها ←</Link><Card className="space-y-5 rounded-[22px] p-6 md:p-8"><p className="text-sm font-bold text-dena-brand">{item.title}</p><h2 className="text-2xl font-extrabold text-dena-deep">{category==="teaching"?"پشتیبان تحصیلی پایه دهم ریاضی":title}</h2><div className="grid gap-3 sm:grid-cols-2"><p className="rounded-xl bg-dena-lavender p-4 text-sm">مؤسسه: آموزشگاه البرز</p><p className="rounded-xl bg-dena-lavender p-4 text-sm">پایه: دهم دورهٔ دوم متوسطه</p></div><p className="text-sm leading-8 text-dena-muted">{category==="teaching"?"این فرصت نمونه برای همکاری اعضای باشگاه به‌عنوان پشتیبان تحصیلی در آموزشگاه البرز است. شرایط همکاری توسط مدرسه تعریف می‌شود.":item.description}</p><p className="text-xs leading-6 text-dena-muted">اعلام علاقه‌مندی به‌معنای پذیرش نهایی نیست؛ این تعامل در حالت پیش‌نمایش ثبت نمی‌شود.</p><Link href={`/student-demo/elite-club/${category}/interest-submitted`} className={buttonClassName()}>اعلام علاقه‌مندی</Link></Card></div>:<div className="space-y-5"><Link href="/student-demo/elite-club/member" className="text-sm font-bold text-dena-brand">بازگشت به باشگاه ←</Link><section className="rounded-[22px] bg-dena-lavender p-6"><p className="text-sm font-bold text-dena-brand">باشگاه نخبگان</p><h2 className="mt-2 text-2xl font-extrabold text-dena-deep">{item.title}</h2><p className="mt-2 text-sm leading-7 text-dena-muted">{item.description}</p></section>{active?<Card className="space-y-4 rounded-[20px] p-5 md:p-6"><div className="flex flex-wrap justify-between gap-3"><h3 className="font-extrabold text-dena-deep">{title}</h3><span className="rounded-full bg-dena-mint/30 px-3 py-1 text-xs font-bold">فرصت فعال</span></div><p className="text-sm text-dena-muted">{category==="teaching"?"آموزشگاه البرز · ریاضی دهم":"فرصت نمونه برای اعضای باشگاه"}</p><Link href={`/student-demo/elite-club/${category}/opportunity`} className={buttonClassName("outline")}>مشاهده جزئیات</Link></Card>:<Card className="p-6 text-sm leading-7 text-dena-muted">در حال حاضر فرصت فعالی برای نمایش وجود ندارد.</Card>}</div>;
}

function StatusPage({ status, category }: {status:string;category?:string}) {
 const names:Record<string,string>={ "interest-submitted":"علاقه‌مندی ثبت شد","request-submitted":"درخواست ثبت شد",pending:"در انتظار بررسی",active:"فرصت فعال",empty:"فرصتی برای نمایش وجود ندارد","not-eligible":"شرایط این فرصت را ندارید",ended:"این فرصت پایان یافته است"};
 return <div className="mx-auto max-w-3xl"><Card className="space-y-4 rounded-[22px] p-6 md:p-8"><p className="text-sm font-bold text-dena-brand">باشگاه نخبگان · وضعیت نمونه</p><h2 className="text-2xl font-extrabold text-dena-deep">{names[status]||"وضعیت فرصت"}</h2><p className="text-sm leading-7 text-dena-muted">این حالت برای تطبیق با فریم‌های وضعیت فیگماست و تغییری در درخواست یا عضویت واقعی ایجاد نمی‌کند.</p><div className="flex flex-wrap gap-3"><Link href={category?`/student-demo/elite-club/${category}`:"/student-demo/elite-club"} className={buttonClassName()}>بازگشت</Link>{category&&<Link href={`/student-demo/elite-club/${category}/status/pending`} className={buttonClassName("outline")}>دیدن حالت‌های دیگر</Link>}</div>{category&&<div className="flex flex-wrap gap-2 pt-2">{Object.keys(names).map(x=><Link key={x} href={`/student-demo/elite-club/${category}/status/${x}`} className="rounded-full border border-dena-border px-3 py-2 text-xs font-semibold text-dena-muted">{names[x]}</Link>)}</div>}</Card></div>;
}

export function EliteClubDemo({ path }: Props) {
 if(path.length===0) return <>{demoBanner}<div className="mt-5"><ClubHome/></div></>;
 if(path[0]==="member") return <>{demoBanner}<div className="mt-5"><MemberHome/></div></>;
 if(path[0]==="registration") {
  const confirm=path[1]==="confirmation";
  return <>{demoBanner}<div className="mt-5">{confirm?<StatusPage status="request-submitted"/>:<Registration/>}{confirm&&<div className="mx-auto mt-4 max-w-3xl"><Link href="/student-demo/elite-club/evaluation" className={buttonClassName()}>ادامه به ارزیابی</Link></div>}</div></>;
 }
 if(path[0]==="evaluation") return <>{demoBanner}<div className="mt-5"><EvalPage step={path.slice(1).join("/")}/></div></>;
 const category=path[0];
 if(categories.some(x=>x.slug===category)){
  if(path[1]==="status"&&path[2]) return <>{demoBanner}<div className="mt-5"><StatusPage status={path[2]} category={category}/></div></>;
  if(path[1]==="interest-submitted") return <>{demoBanner}<div className="mt-5"><StatusPage status="interest-submitted" category={category}/></div></>;
  return <>{demoBanner}<div className="mt-5"><Opportunities category={category} detail={path.length>1}/></div></>;
 }
 return <>{demoBanner}<div className="mt-5"><ClubHome/></div></>;
}
