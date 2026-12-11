# تحویل اپ دانش‌آموز دنا — نسخهٔ آزمایشی موبایل (PWA)

## هدف و اجرای محلی

این نسخه برای ساخت و آزمون همهٔ مسیرهای اصلی دانش‌آموز با دادهٔ غیرواقعی است. با Node 22 و npm 11 ابتدا `npm ci`، سپس `DENA_DEMO_MODE=enabled DENA_DEMO_SIGNING_KEY=local-test-secret npm run dev` را اجرا کنید و `/student/demo` را باز کنید.

این یک وب‌اپ قابل نصب (PWA) است، نه APK/اپ Native. مسیرهای عملیاتی `/student/*` همچنان ورود معتبر، مجوز دانش‌آموز و PostgreSQL واقعی می‌خواهند؛ مسیرهای نمونه به آن رکوردها دسترسی ندارند.

## ماتریس مسیرهای فیگما و اتصال آزمایشی

| طراحی مرجع فیگما | مسیر نمونه | عملیات |
|---|---|---|
| خانه 280:120 و 287:238 | `/student/demo` | داشبورد، دوره و آمار |
| دوره‌ها 287:856 و جزئیات 293:323 | `/courses`, `/course/math-10` | جست‌وجو، مشاهده سرفصل و پیشرفت |
| یادگیری 298:778 و یادداشت 299:178 | `/learn/math-10/9` | تکمیل جلسه و ثبت یادداشت؛ بدون ویدئوی واقعی |
| آزمون 302:740، 308:735، 319:818، 335:771 | `/assessments`, `/assessment/practice-functions`, `/attempt/practice-functions`, `/results/practice-functions` | شروع، انتخاب پاسخ، مرور، بررسی سمت سرور و کارنامه غیررسمی |
| رشد 344:1055 | `/growth` | پیشرفت نمونه |
| باشگاه 349:1039؛ ثبت‌نام/ارزیابی 392:3201–4342 | `/elite-club`, `/elite-club/register`, `/elite-club/evaluation`, `/elite-club/evaluation/review`, `/elite-club/evaluation/result` | ثبت‌نام آزمایشی، پرسش‌نامه، ارسال برای بررسی؛ بدون عضویت |
| خدمات آموزشی 365:1324، رفاهی 378:1495 و کسب‌وکار 385:1821 | `/services/{educational,welfare,business}` | درخواست و وضعیت آزمایشی بدون تخصیص واقعی |
| تیم دوره و گفتگو 531:1828، 531:2161 و رفع اشکال 531:2321 | `/team/math-10`, `/team/math-10/supporter`, `/problem-solving` | پیام و درخواست جلسه نمونه؛ بدون ارسال و رزرو واقعی |
| پروفایل 353:1144 و ویرایش 353:1335 | `/profile`, `/profile/edit` | تغییر اطلاعات نمونه |
| اعلان، پشتیبانی، حریم خصوصی 401:1989، 401:2041، 401:1959 | `/notifications`, `/support`, `/support/new`, `/privacy` | صندوق نمونه، تیکت، بازنشانی |
| معلم هوشمند | `/ai-tutor` | توضیح وضعیت مدل؛ تولید پاسخ واقعی فعال نیست |

تمام مسیرهای بالا بعد از پیشوند `/student/demo` هستند.

## بک‌اند و امنیت دادهٔ آزمایشی

- `GET /api/student/demo`: کاتالوگ نمونه، پرسش‌های آزمایشی و وضعیت بدون افشای کلید پاسخ.
- `POST /api/student/demo/actions`: اعتبارسنجی عملیات در سرور و امضای وضعیت در کوکی HTTP-only با SameSite Strict. وضعیت نمونه حداکثر یک هفته حفظ می‌شود، وارد PostgreSQL رسمی نمی‌شود و هیچ مجوز عملیاتی نمی‌سازد.
- برنامهٔ نمایشی بدون فعال‌سازی صریح غیرفعال است. در محیط Production به مجوز جداگانهٔ `DENA_DEMO_ALLOW_PRODUCTION=enabled` و کلید امضا نیاز دارد؛ نباید روی سرویس عملیاتی عمومی فعال شود.
- ارسال پیامک، پرداخت، عضویت و ارزیابی انسانی، نمرهٔ رسمی، تماس زنده و دادهٔ شخصی واقعی در این جریان وجود ندارند. همهٔ وضعیت‌ها با برچسب آزمایشی نمایش داده می‌شوند.
- Service Worker پاسخ خصوصی و API را ذخیره نمی‌کند؛ نصب عملی روی دستگاه و تطبیق پیکسلی همهٔ فریم‌ها هنوز باید اعتبارسنجی شود.

## آزمون

Vitest گذارهای قانونی، امضا، ثبت درس و درخواست‌های نمونه را می‌سنجد. Playwright در CI صفحه‌های خانه، دوره، تمرین، باشگاه، خدمات، پشتیبانی، تیم دوره، پروفایل، نمایش RTL موبایل و manifest را آزمایش می‌کند. پذیرش فقط وقتی معتبر است که تمام مشاغل CI برای آخرین SHA سبز باشند.

## محدودیت محصول

این تکمیل تجربهٔ تعاملی با دادهٔ آزمایشی است و جایگزین قراردادهای اصلی عضویت و ارزیابی انسانی، محتوای واقعی رسانه، سرویس‌های بیرونی یا تست نصب Native/Android نیست. خرید، OTP و درگاه طبق تصمیم فعلی خارج از محدودهٔ این تحویل‌اند.

## تطبیق پیش‌نمایش عمومی PR #44

مسیر عمومی `/student-demo` از `/student/demo` (نسخه session synthetic) و `/student` عملیاتی جداست. manifest مستقل `/student-demo-preview.webmanifest` و نصب `/student-demo/install` اضافه شده‌اند. Service Worker فقط navigation همان مسیر را در قطع شبکه با صفحه ثابت عمومی جایگزین می‌کند؛ هیچ پاسخ navigation یا API یا رسانه را cache نمی‌کند. نصب واقعی روی دستگاه تأیید نشده است. manifest عملیاتی و session synthetic تغییر نکرده‌اند. سیاست عرضه APK عمومی جداگانه حل نشده است.


## Offline cache hardening

Public showcase worker now embeds the fixed offline notice and returns it as a 503/no-store response only for a failed same-origin showcase GET navigation. It does not populate Cache Storage or fetch an offline document during installation. Online navigation uses fetch cache:no-store; activation removes the previously owned demo-offline and legacy student-shell cache namespaces without deleting unrelated caches. The legacy student worker also removes its old shell cache and bypasses HTTP cache for intercepted navigations; it is not newly registered in operational routes. Browser tests seed the old caches and an unrelated cache, verify cleanup/isolation and offline 503. These controls do not establish device installation acceptance, erase previously delivered data, or guarantee absence of all browser/network caching for non-navigation assets. APK release policy unchanged.
