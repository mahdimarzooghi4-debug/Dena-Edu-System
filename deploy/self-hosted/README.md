# استقرار کامل دنا روی سرور خودمان

این بسته، برنامهٔ Next.js، PostgreSQL با TLS داخلی، اجرای migration، reverse proxy با TLS عمومی و worker تماس را روی Docker Compose آماده می‌کند. هیچ داده‌ای از Render حذف یا جابه‌جا نمی‌شود تا سرور مقصد آماده و بررسی شود. LiveKit از راهنمای مستقل [`../livekit/README.md`](../livekit/README.md) نصب می‌شود؛ برای رسانهٔ زنده، سرور/شبکه باید UDP عمومی داشته باشد.

برای سرویس اختیاری معلم Qwen، [راهنمای پایلوتِ شبکهٔ داخلی](QWEN_PILOT.md) را ببینید. پیش‌فرض دنا بدون سرویس مدل نصب می‌شود.

## سرور پایلوت

- Linux x86_64 با دسترسی root، Docker Engine و Docker Compose v2.
- شروع پیشنهادی برای برنامه و DB: 4 vCPU، 8–16 GB RAM، 80 GB SSD و IP عمومی ثابت. این برآورد برای Stage و پایلوت کم‌ترافیک است، ظرفیت کاربران هم‌زمان را تضمین نمی‌کند.
- دامنهٔ اصلی باید به IP سرور برسد؛ پورت‌های TCP 80 و 443 برای Caddy باز باشند. پورت PostgreSQL در اینترنت باز نمی‌شود.
- اگر LiveKit روی همین میزبان باشد، پورت‌های UDP تماس نیز باید مستقیم به همان سرویس برسند؛ اگر زیرساخت شبکه یا فایروال این کار را نمی‌کند، LiveKit روی VM جدا اجرا می‌شود.

## آماده‌سازی امن

1. مخزن را روی سرور clone کنید و `.env.example` را به `.env` کپی کنید. مقادیر دامنه و PostgreSQL را قرار دهید. برای پسورد DB از رشتهٔ hex تولیدشده با `openssl rand -hex 32` استفاده کنید تا در `DATABASE_URL` نیاز به URL-encoding نداشته باشد.
2. `app.env.example` را به `app.env` کپی کنید. دامنه، `BETTER_AUTH_URL`، `BETTER_AUTH_SECRET` تصادفی و `DATABASE_URL` را با پسورد DB یکسان تنظیم کنید. پارامتر TLS دیتابیس باید باقی بماند:

   ```text
   postgresql://dena_app:<same-password>@db:5432/dena?sslmode=verify-full
   ```

   Set `DATABASE_SSL_CA=/run/secrets/postgres-ca.crt`; Dena's postgres.js client uses this CA to verify the private database certificate and hostname.

   برای تولید secret از `openssl rand -hex 32` استفاده کنید؛ secret واقعی را در Git، چت یا log قرار ندهید. نگه‌داشتن feature flags روی `0` باعث می‌شود درگاه‌ها و APIهای بیرونیِ هنوز پیکربندی‌نشده خاموش بمانند.
3. روی دستگاه امن مدیر، گواهی داخلی PostgreSQL را بسازید:

   ```sh
   bash deploy/self-hosted/generate-postgres-tls.sh
   ```

   `ca.key` را آفلاین و خارج از سرور نگه دارید. فایل‌های `ca.crt`، `server.crt` و `server.key` را امن به مقصد منتقل کنید؛ روی سرور مالکیت `server.key` را به UID 999 بدهید و دسترسی آن را فقط برای مالک نگه دارید.
4. پیش از بالا آوردن سرویس، مطمئن شوید دامنه به IP همین سرور resolve می‌شود. Caddy برای گرفتن گواهی عمومی باید از اینترنت روی پورت 80/443 قابل دسترس باشد.

## ساخت و اجرای Stage

فرمان‌ها از ریشهٔ مخزن اجرا می‌شوند:

```sh
docker compose --env-file deploy/self-hosted/.env -f deploy/self-hosted/compose.yaml build web migrate
docker compose --env-file deploy/self-hosted/.env -f deploy/self-hosted/compose.yaml up -d db
docker compose --env-file deploy/self-hosted/.env -f deploy/self-hosted/compose.yaml run --rm migrate
docker compose --env-file deploy/self-hosted/.env -f deploy/self-hosted/compose.yaml up -d web caddy
```

برای بررسی اولیه از بیرون محیط، `node scripts/verify-stage-smoke.mjs https://<DENA_DOMAIN>` را اجرا کنید. نتیجهٔ سبز این مرحله فقط صفحه‌های عمومی، اتصال DB و رد دسترسی ناشناس را تأیید می‌کند؛ ورود واقعی، نقش‌ها و دسترسی به دوره باید جداگانه با حساب آزمایشی بررسی شوند.

بررسی کنید `https://<DENA_DOMAIN>/api/health/live` و `/api/health/ready` سالم باشند؛ سپس ورود، کوکی‌های secure، ثبت‌نام آزمایشی، migration و restart سرور را بررسی کنید. پورت 3000 و 5432 نباید از اینترنت در دسترس باشند. برای Stage نام/دامنه و secret جدا از Production استفاده کنید.

## نصب پایه بدون دسترسی به رجیستری بین‌المللی

ساخت معمول Docker به رجیستری Docker و npm نیاز دارد. قبل از قطع دسترسی، روی
میزبان مورد اعتمادِ متصل به اینترنت، از **شناسهٔ کامل همان کامیت تأییدشده**
بستهٔ Linux x86_64 بسازید. این بسته فقط تصویرهای برنامه، migrator، PostgreSQL
و Caddy و فایل‌های نصبِ کامیت‌شده را دارد؛ داده، وزن Qwen، رمز و گواهی واقعی
در بسته قرار نمی‌گیرند. محیط Docker/Compose باید از قبل نصب باشد.

```sh
bash deploy/self-hosted/offline-images.sh pack "$REVISION" "$NEW_BUNDLE_DIRECTORY"
```

روی مقصد غیرمتصل، پوشهٔ بسته را کپی کنید و checksum فایل `SHA256SUMS` و
شناسهٔ کامیت را از کانال امنِ جداگانه با سازنده تطبیق دهید. اسکریپت نصب را
از نسخهٔ تأییدشده در دست داشته باشید؛ آن را از بستهٔ ناشناخته اجرا نکنید.

```sh
bash /path/to/verified/offline-images.sh import "$REVISION" "$BUNDLE_DIRECTORY" "$TRUSTED_MANIFEST_SHA256"
tar -xzf "$BUNDLE_DIRECTORY/install-files.tar.gz" -C "$NEW_INSTALL_DIRECTORY"
cd "$NEW_INSTALL_DIRECTORY"
```

فایل‌های `.env` و `app.env` و TLS دیتابیس را مطابق آماده‌سازی امن بالا در
مقصد بسازید. در `.env` مقدار `DENA_OFFLINE_REVISION` را همان کامیت بگذارید.
برای TLS مرورگر، زنجیرهٔ کامل و کلید از پیش تهیه‌شدهٔ دامنه را به‌صورت
`deploy/self-hosted/secrets/edge/fullchain.pem` و
`deploy/self-hosted/secrets/edge/privkey.pem` قرار دهید. گواهی باید برای
دامنه معتبر باشد و زنجیره‌اش در مرورگرهای مقصد مورد اعتماد باشد. کلید را
با دسترسی محدود نگه دارید. این حالت از CA خارجی خودکار گواهی نمی‌گیرد و
تمدید گواهی از قبل بر عهدهٔ اپراتور است.

پیش از بالا آوردن Docker، با OpenSSL 3 اعتبار زمانی، نام دامنه، زنجیرهٔ
مورد اعتماد میزبان و تطابق کلید را بررسی کنید. به‌جای نمونه، همان
`DENA_DOMAIN` مقصد را بگذارید:

```bash
bash deploy/self-hosted/verify-edge-tls.sh <DENA_DOMAIN>
```

برای CA خصوصی، مسیر فایل CA مورد اعتماد را به‌عنوان آرگومان دوم بدهید؛
فایل گواهی سرور را به‌جای یک CA تأییدشدهٔ مستقل استفاده نکنید. این
بررسی محلی است و رسیدن DNS، اعتماد دستگاه کاربران یا HTTPS از شبکهٔ
مقصد را تأیید نمی‌کند. اگر خطا داد، قبل از نصب آن را برطرف کنید.

برای نصب پایهٔ Stage، پیش از راه‌اندازی، تنظیمات نهایی Compose را با
Python 3 بررسی کنید. به‌جای نمونه‌ها، همان شناسهٔ کامل بسته و دامنهٔ
تأییدشدهٔ Stage را وارد کنید:

```bash
python3 deploy/self-hosted/verify-offline-config.py "$REVISION" "$STAGE_DOMAIN"
```

این بررسی اختلاف دامنهٔ پراکسی و ورود، مقادیر نمونهٔ رمز، عدم تطابق
اتصال دیتابیس و TLS، تصویر نامرتبط، پورت ناخواستهٔ سرویس داخلی، و روشن
بودن اتصال‌های اختیاری را رد می‌کند. خروجی تنظیمات و رمز چاپ نمی‌شود و
هیچ سرویسی بالا نمی‌آید. این گیت مخصوص Stage پایه با همان کاربر دیتابیس
در فایل‌های نمونه است؛ جایگزین تفکیک نقش‌های Production، گواهی HTTPS و
تست واقعی مقصد نیست. فعال‌کردن اتصال‌ها مرحله‌ای جداست.

روی میزبان مقصد، درست پیش از راه‌اندازی، شناسهٔ تصاویر محلی را دوباره
با فهرست معتبر بسته تطبیق دهید. نام و tag یکسان کافی نیست. اگر این
فرمان خطا داد، هیچ سرویسی را بالا نیاورید و از بستهٔ معتبر دوباره وارد کنید:

```bash
bash /path/to/verified/offline-images.sh verify "$REVISION" "$BUNDLE_DIRECTORY" "$TRUSTED_MANIFEST_SHA256"
```

این فرمان فهرستِ تصاویر را با هشِ معتبر و شناسهٔ واقعی تصویرهای واردشده
می‌سنجد؛ image جدید وارد یا اجرا نمی‌کند. جایگزین بررسی کاملِ زمان
`import` یا نگه‌داری امنِ فایل‌های استخراج‌شده نیست. اپراتور باید همان
بایت‌های آزموده‌شده را خصوصی نگه دارد؛ ساخت دوباره
از همان کامیت ممکن است به‌دلیل پایه‌های رجیستری یکسانِ بایت‌به‌بایت نباشد.

```bash
compose=(docker compose --env-file deploy/self-hosted/.env -f deploy/self-hosted/compose.yaml -f deploy/self-hosted/compose.offline.yaml)
"${compose[@]}" config --quiet
"${compose[@]}" up -d --no-build --pull never db
"${compose[@]}" run --rm --pull never migrate
"${compose[@]}" up -d --no-build --pull never web caddy
```

گیت نصب موفق، بررسی HTTPS، سلامت دیتابیس، ورود واقعی آزمایشی و تفکیک نقش‌ها
از شبکهٔ کاربران است؛ در تست قطع اینترنت بین‌الملل DNS و اعتماد مرورگر را هم
بسنجید. این بسته جایگزین تست تماس، پیامک، رسانه یا سرویس اختیاری
[Qwen خصوصی](QWEN_PILOT.md) نیست.

## تحویل خصوصی بسته و راه‌اندازی یک‌بارهٔ نخستین مدیر

بستهٔ تصویر Dockerِ این نسخه را خودِ اپراتور روی میزبان سازندهٔ مورد اعتماد
تهیه می‌کند. خروجی را در artifact یا Release عمومی GitHub قرار ندهید. فایل‌ها
را فقط به اپراتور مجاز از مسیر خصوصی و تأییدشده منتقل کنید و hashِ
`SHA256SUMS` و شناسهٔ کامیت را از کانال امنِ جداگانه تطبیق دهید. CI فقط
بسته و دادهٔ آزمایشی را روی runner موقت می‌سازد و تحویل نمی‌دهد.

این گام برای Stage یا Production خودکار نیست. ابتدا با پیامک واقعیِ مختص
دنا، دو حساب متفاوت با شمارهٔ تأییدشده و عضویت فعال دانش‌آموز بسازید.
هیچ شماره یا نقش مدیری در نصب، مهاجرت یا seed تزریق نشود. دو نفر از مسیر
عملیاتی هویت هر دو حساب و مرجع درخواست را تأیید کنند؛ یک backup معتبر
قبل از تغییر داشته باشید. برای اجرا، تنها روی میزبان مدیریتیِ مجاز با
دسترسی محدودِ پایگاه‌داده کار کنید. دیتابیس باید TLS و CA معتبر و رشتهٔ
اتصال `sslmode=verify-full` داشته باشد. نقش پایگاه‌دادهٔ برنامه در محیط واقعی
نباید superuser باشد؛ الگوی Compose آزمایشی به‌تنهایی نقش‌های production را
تفکیک نمی‌کند.

مقادیر `DATABASE_URL` (اتصال مخصوص عملیات)،
`DENA_ADMIN_OPERATOR_ID`، `DENA_ADMIN_TARGET_USER_ID`،
`DENA_ADMIN_APPROVAL_REFERENCE` و
`DENA_ADMIN_BOOTSTRAP_CONFIRM=CREATE_FIRST_DENA_ADMIN`
را فقط در محیط امن فرایند اپراتور تنظیم کنید. در همان آرایهٔ Bashِ
`compose` بخش نصب آفلاین، با تصویر migrator واردشده اجرا کنید:

```bash
"${compose[@]}" run --rm --pull never \
  -e DATABASE_URL -e DENA_ADMIN_OPERATOR_ID -e DENA_ADMIN_TARGET_USER_ID \
  -e DENA_ADMIN_APPROVAL_REFERENCE -e DENA_ADMIN_BOOTSTRAP_CONFIRM \
  migrate npm run admin:bootstrap:first
```

این فرمان فقط نام متغیرها را در خط فرمان می‌آورد. مرجع تغییر را در گزارش
محدود عملیات و نه در لاگ عمومی ثبت کنید؛ گذرواژه، شمارهٔ موبایل، UUID و OTP
را به چت یا لاگ نفرستید. پس از موفقیت، متغیرها را از محیط عملیاتی پاک کنید،
درخواست تکراری را تنها در Stage آزمایشی بررسی کنید و در محیط واقعی دسترسی
همان مدیر و ثبت ممیزی را بررسی کنید. این فرمان نه پنل وب دارد، نه راه جایگزین
پیامک، نه ابزار بازیابی مدیر. وقتی مدیر قبلاً ساخته شده باشد، ادامه از این
فرمان ممکن نیست.

## انتقال PostgreSQL از Render بدون حذف نسخهٔ مبدأ

1. ابتدا مقصد را به‌صورت Stage با دیتابیس خالی بالا بیاورید و رفتار برنامه را بررسی کنید.
2. در پنجرهٔ انتقال، نوشتن روی نسخهٔ Render را متوقف کنید، از دیتابیس Render یک `pg_dump --format=custom --no-owner --no-acl` بگیرید و فایل را رمزگذاری‌شده به سرور منتقل کنید. مقدار اتصال Render را در shell history، خروجی فرمان یا گفتگو چاپ نکنید.
3. snapshot را به دیتابیس تازهٔ مقصد restore کنید؛ owner/ACL را طبق roleهای مقصد تنظیم کنید. تعداد جدول‌ها، رکوردهای کلیدی، کاربران/عضویت‌ها، migration ledger و داده‌های دوره‌ها را با queryهای فقط‌خواندنی تطبیق دهید.
4. `drizzle-kit migrate` را اجرا کنید، سلامت `/api/health/ready` را بررسی کنید و تست ورود و عملیات مهم را با حساب Stage انجام دهید.
5. پس از آماده‌شدن دامنهٔ Production، DNS را تغییر دهید. Render و snapshot آن را تا پایان دورهٔ اطمینان نگه دارید تا rollback ممکن باشد؛ پس از تغییر DNS هر دو دیتابیس هم‌زمان قابل نوشتن نباشند.

دستور restore دقیق باید بر اساس نسخهٔ PostgreSQL، schema و نوع دسترسی دیتابیس مبدأ در پنجرهٔ انتقال نهایی شود. این راهنما هنوز به هیچ Render service یا VPS وصل نشده و هیچ داده‌ای را کپی/حذف نکرده است.

پس از استقرار و آزمون LiveKit، `DENA_LIVEKIT_ENABLED=1` و `DENA_LIVEKIT_ROOM_CONTROL_ENABLED=1` را در `app.env` قرار دهید و worker را با `docker compose --env-file deploy/self-hosted/.env -f deploy/self-hosted/compose.yaml --profile livekit up -d livekit-quota-worker` اجرا کنید. تا پیش از آماده‌شدن webhook، سرور رسانه و تست تماس از دو شبکه، این flagها را روشن نکنید.

## پشتیبان و بازیابی

Volume محلی به‌تنهایی backup نیست. قبل از Production باید backup رمزگذاری‌شده و خارج از همین failure domain، retention، پایش موفقیت job، آزمون restore و مسئول عملیاتی مشخص شود. پورت DB را عمومی نکنید. نسخهٔ پایلوت Compose جایگزین PostgreSQL HA یا برنامهٔ DR برای انتشار ملی نیست.

## موارد وابسته به زیرساخت مقصد

برای نصب و انتقال واقعی باید IP/سیستم‌عامل سرور، دامنه‌ای که DNS آن در اختیار شماست، دسترسی ترمینال مدیریتی، مشخصات دیتابیس فعلی Render (بدون ارسال secret در چت)، و روش/زمان پنجرهٔ قطع نوشتن مشخص باشند. در ابزار فعلی این نشست اتصال SSH یا پنل VPS نداریم؛ بنابراین این فایل‌ها بستهٔ آمادهٔ استقرارند، نه اعلام انجام migration.
