# دانلود APK آزمایشی دانش‌آموز دنا و تطبیق اندروید

## قرارداد فعلی شاخه یکپارچه

- مسیر عمومی `/download/android` دو گزینهٔ دانلود APK و مشاهده/نصب وب‌اپ نمایشی را ارائه می‌دهد. دانلود به ورود احتیاج ندارد.
- فایل تثبیت‌شده `public/downloads/dena-student-android-v0.1.4-preview.apk` همان باینری موجود در main است، نه خروجی تازه CI. نسخه 0.1.4-debug، حداقل Android 8، حجم 41253 بایت و SHA-256:
  `9b2eb1dcd4200aab6cd632335a30cf2ed33401a973ea58953971b0cb51661a48`.
- مسیر `/download/android/apk` پیش از پاسخ موفق، طول و SHA-256 را با قرارداد `src/lib/dena-android-download.ts` تطبیق می‌دهد؛ در صورت عدم تطابق یا فقدان فایل، 503. مسیر `/download/android/checksum` مقدار ثابت مورد انتظار را اعلام می‌کند.
- این APK از مسیر static عمومی نیز قابل دسترسی است. نباید ادعای کنترل انتشار fail-closed برای کل باینری کرد.
- مقصد WebView نسخه نمایشی `https://dena-student-demo.onrender.com/student-demo` است. این APK با امضای debug، داده نمونه و نیاز به اینترنت عرضه شده، نه به‌عنوان اپ حساب واقعی یا پرداخت.
- اجرای CI، ساخت artifact و تست emulator مجوز انتشار APK جدید نیست. مرحله انتشار GitHub pre-release صرفاً برای workflow_dispatch با publish_preview=true فعال می‌شود؛ هیچ dispatch انتشار، تغییر تگ، باینری یا استقرار در این مرحله انجام نشده است.

## شواهد تطبیق PR #46 و #55

Snapshot بررسی‌شده PR #103: `66b1dba92cca7d5d25540f952b30b4a5399e5410`.
مبدأ #46: `36f60efdcd6e25aa0e4d7c058d3d4a0bbca1f832`.
مبدأ #55: `1cecf1e3ae992b9b855beff1cc0fe35263e5531e`.

هر 25 مسیر تغییرکرده در هر دو PR (23 فایل android-student، یک workflow و یک تست student-demo) در snapshot بررسی‌شده با SHA blob هر دو مبدأ برابرند. از جمله Java، Gradle، manifest، PNG و XML آیکون، اسکریپت emulator و تست مرورگر. پس از این ممیزی تنها فیلترهای مسیر workflow برای بررسی تغییرات قرارداد دانلود و مستندات توسعه یافته‌اند؛ مراحل ساخت و انتشار و فایل‌های native ثابت‌اند.

- Android CI #46: 42474295221؛ Android CI #55: 42492824659. هر دو Android debug job موفق، تست JVM و emulator API 28 و 35 موفق و انتشار pre-release skipped.
- Foundation و سه integration job در snapshot PR #103: 48046166399 موفق. این اجرا Android job نداشته است.
- اجرای تازه Android بر اساس HEAD یکپارچه برای اطمینان از عدم پسرفت درخواست می‌شود از طریق تغییر workflow در PR؛ این تست‌ها مقصد نمایشی میزبانی‌شده را می‌آزمایند و جایگزین تست نصب دستگاه واقعی یا Stage یکپارچه نیستند.

## اختلاف سیاست انتشار PR #44

PR #44 در `3a1d379ee82518b814a3d1c43e4af973a464dd6a` همان باینری (Git blob `64218d2dc773c65d178999efcadf36bd677a2e6c`) را به private-assets منتقل و دانلود را به DENA_PUBLIC_ANDROID_APK_ENABLED وابسته می‌کند. در مقابل main `9cfe1b095484440fabd2ebb7268bf78f612c2656` همان فایل عمومی و صفحه دو گزینه APK/PWA را دارد. این تعارض تغییر سیاست انتشار است، نه اختلاف نسخه APK. فعلاً main و رفتار موجود حفظ می‌شود؛ انتقال به private-assets یا تغییر سیاست عرضه عمومی نیازمند تصمیم صریح مالک است. این تصمیم یک مانع باز برای پذیرش نهایی تفاوت #44 محسوب می‌شود.

manifest فعلی Next.js برای /student/ با manifest و service worker نمایشی #44 متفاوت است. تطبیق PWA، scope و caching باید مستقل انجام شود؛ cache کردن اطلاعات حساب، پاسخ API خصوصی، داده دانش‌آموز یا پرداخت مجاز فرض نمی‌شود. عدم وجود service worker مبدأ در این snapshot به معنی تکمیل PWA نیست.
