# جریان مدار (Jaryan Madar)

**پلتفرم خودکارسازی گردش‌کار دوزبانه (فارسی RTL / انگلیسی LTR)** با معماری ماژولار، موتور اجرای واقعی سمت سرور (`Node.js` + `TypeScript`)، رمزنگاری امن `AES-256-GCM`، جریان زنده رویدادها (`SSE`)، طراحی اختصاصی **Matte Obsidian Tactile Studio** و سازنده هوشمند گردش‌کار.

---

## ویژگی‌های کلیدی

- **معماری ماژولار Monorepo**: تفکیک کامل `client/`، `server/` و `shared/` بدون فایل‌های سنگین و یکپارچه.
- **طراحی اختصاصی (ضد کلیشه)**: پالت رنگی `#0C0D10` با شبکه نقطه‌ای `#1E2128`، رنگ برند `Signal Terracotta (#E85D3F)`، رنگ‌های مات و تخت برای دسته‌بندی نودها و بدون گرادیان‌های نئونی یا ایموجی در رابط کاربری.
- **پشتیبانی کامل دوزبانه**: فارسی (`RTL` با فونت `Vazirmatn`) به‌عنوان پیش‌فرض و سوئیچ آنی به انگلیسی (`LTR` با فونت `Inter` و `JetBrains Mono`).
- **موتور اجرای واقعی DAG در بک‌اند**: بدون نود ساختگی؛ اجرای همه‌چیز سمت سرور (بدون مشکل `CORS`) با `Express`، `SQLite (better-sqlite3)` و استریم زنده وضعیت نودها با `SSE`.
- **امنیت گاوصندوق کلیدها (`AES-256-GCM`)**: تمام کلیدهای API و توکن‌ها روی سرور رمزنگاری می‌شوند و هرگز به مرورگر، فایل JSON خروجی یا پرامپت هوش مصنوعی ارسال نمی‌شوند.
- **انیمیشن‌های فنری و واکنش‌گرایی کامل**: نوار ناوبری جمع‌شونده در دسکتاپ (`64px / 220px`)، داک شناور موبایل با `backdrop-filter: blur(16px)`، شیت‌های پایین‌کشیدنی لمسی (`50% / 92%`) و چیدمان عمودی هوشمند نودها در موبایل.
- **معمار هوشمند گردش‌کار (`AI Architect`) و عیب‌یابی خطا**: پشتیبانی از **Google Gemini** (مدل پیش‌فرض `gemini-3.1-flash-lite`) و هر **API سازگار با OpenAI** با تزریق زنده فهرست نودهای واقعی و محافظ صداقت (Honesty Guardrail).

---

## ساختار پوشه‌ها

```text
jaryan-madar/
├── shared/src/types.ts          # قراردادهای مشترک TypeScript
├── server/src/
│   ├── db/                      # اسکیما و مخازن SQLite (WAL mode)
│   ├── engine/                  # موتور DAG، مفسر {{...}}، Retry و Loop Guard
│   ├── nodes/                   # ۲۹ نود واقعی در فایل‌های مستقل + Registry مرکزی
│   ├── services/                # AES-256-GCM، Scrubbing، Cron، Webhook، SSE و AI
│   └── routes/                  # مسیرهای تمیز REST و SSE
└── client/src/
    ├── components/canvas/       # React Flow، کارت نود، لبه‌های انیمیشنی، Picker
    ├── components/inspector/    # تنظیمات پویا، ویرایشگر {{...}}، درخت JSON، Retry
    ├── components/console/      # کنسول زنده قابل تغییر اندازه
    ├── components/ai/           # معمار هوشمند و تشخیص خطا
    ├── components/layout/       # NavRail دسکتاپ، MobileDock، TopHeader، BottomSheet
    ├── pages/                   # داشبورد، گردش‌کارها، بوم، گاوصندوق، تاریخچه، تنظیمات
    ├── i18n/                    # دیکشنری کامل فارسی و انگلیسی
    └── styles/                  # توکن‌های دقیق رنگ، انیمیشن و استایل پایه
```

---

## راه‌اندازی و اجرا

### ۱. پیش‌نیازها
- Node.js نسخه `20+`
- npm نسخه `10+`

### ۲. نصب وابستگی‌ها
```bash
npm install
```

### ۳. تنظیم متغیرهای محیطی (`.env`)
فایل `.env.example` را به `.env` کپی کرده و کلید رمزنگاری `VAULT_MASTER_KEY` را تولید کنید:

```bash
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

مهم‌ترین متغیرها:
- `PORT`: پورت بک‌اند (پیش‌فرض `3001`)
- `VAULT_MASTER_KEY`: کلید ۳۲ بایتی (`64` کاراکتر هگز) برای رمزنگاری `AES-256-GCM`
- `DATABASE_PATH`: مسیر فایل SQLite (پیش‌فرض `./data/jaryan-madar.db`)
- `GEMINI_DEFAULT_MODEL`: مدل پیش‌فرض جمینای (`gemini-3.1-flash-lite`)

### ۴. اجرا در محیط توسعه
```bash
npm run dev
```
- رابط کاربری: `http://localhost:5173`
- بک‌اند و وب‌هوک‌ها: `http://localhost:3001`

### ۵. ساخت نسخه نهایی و تست‌ها
```bash
npm run typecheck
npm run build
npm run test:e2e
```

---

## فهرست کامل نودهای واقعی (۲۹ نود)

### شروع‌کننده‌ها (Triggers)
| نود | توضیح |
|---|---|
| `manual_trigger` | شروع دستی با JSON اولیه قابل ویرایش |
| `schedule_trigger` | زمان‌بند واقعی پس‌زمینه با `node-cron` (بازه، روزانه یا Cron دلخواه) |
| `webhook_trigger` | ساخت آدرس زنده `/api/webhooks/:id` با پشتیبانی GET/POST/PUT و هدر امنیتی |
| `rss_trigger` | دریافت واقعی فیدهای RSS/Atom و تشخیص آیتم‌های جدید |

### منطق و کنترل جریان (Logic & Flow)
| نود | توضیح |
|---|---|
| `if_condition` | دو خروجی True / False با عملگرهای مقایسه و AND/OR |
| `switch_node` | مسیریابی چندشاخه‌ای + خروجی Fallback |
| `filter_node` | عبور دادن فقط آیتم‌های منطبق با شرط |
| `merge_node` | ادغام شاخه‌ها (Append، Index، Key و Wait for All) |
| `loop_batches` | دسته‌بندی آرایه با خروجی Loop و Done + محافظ ضد حلقه بی‌نهایت |
| `wait_delay` | مکث واقعی سمت سرور (ثانیه / دقیقه) |
| `stop_and_error` | توقف عمدی با پیام خطای تشخیصی سفارشی |

### داده و تبدیل (Data & Transform)
| نود | توضیح |
|---|---|
| `code_js` | اجرای JavaScript ایزوله (`vm`) با محدودیت زمانی |
| `edit_fields` | افزودن، ویرایش، تغییر نام و حذف فیلدها با `{{...}}` |
| `split_out` | تبدیل یک فیلد آرایه به آیتم‌های مستقل |
| `aggregate_summarize` | جمع، میانگین، تعداد، حداقل، حداکثر و Group By |
| `sort_limit` | مرتب‌سازی صعودی/نزولی و محدودیت تعداد |
| `remove_duplicates` | حذف آیتم‌های تکراری بر اساس کلید |
| `date_time` | تبدیل منطقه زمانی (`Asia/Tehran`)، تقویم شمسی (جلالی) و اختلاف دو تاریخ |
| `html_extractor` | استخراج داده از HTML خام با `cheerio` و CSS Selector |
| `format_converter` | تبدیل واقعی بین JSON، CSV، XML و Markdown |

### شبکه، حافظه ماندگار و سرویس‌ها (Network & Apps)
| نود | توضیح |
|---|---|
| `http_request` | درخواست کامل HTTP/REST/GraphQL با هدر، Query، Auth امن و Timeout |
| `kv_storage` | حافظه ماندگار SQLite (Set, Get, Increment, Delete, List) |
| `telegram_bot` | ارسال پیام، Markdown، تصویر، دکمه شیشه‌ای و `getUpdates` |
| `github_api` | خواندن مخازن، ایشوها، کامیت‌ها و ساخت ایشو |
| `discord_notify` | ارسال پیام و Embed غنی با Webhook یا Bot API |
| `send_email` | ارسال واقعی ایمیل با `nodemailer` (SMTP) |
| `web_search` | جستجوی واقعی وب با خروجی ساختاریافته عنوان، لینک و خلاصه |

### هوش مصنوعی (AI & Agents)
| نود | توضیح |
|---|---|
| `ai_agent` | اتصال واقعی به Gemini یا هر API سازگار با OpenAI، حالت JSON و حافظه |
| `ai_classifier` | دسته‌بندی متن در شاخه‌های مجزا و خلاصه‌سازی ساختاریافته |

---

## استقرار زنده (Deploy)

### ۱. استقرار یک‌کلیکی روی Render
این مخزن شامل فایل آماده [`render.yaml`](./render.yaml) و [`Dockerfile`](./Dockerfile) برای اجرای کامل بک‌اند (`Node.js` + `Express` + `SQLite`) و فرانت‌اند (`React` / `Vite`) روی یک سرویس است:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Dictator-D/jaryan-madar)

- متغیر `VAULT_MASTER_KEY` به‌صورت خودکار توسط Render تولید می‌شود (`generateValue: true`) و سرور از آن کلید ۳۲ بایتی `AES-256-GCM` مشتق می‌کند.
- برای ماندگاری دائم فایل `SQLite` پس از Restart یا Redeploy، پلن سرویس را به `Starter` تغییر داده و بخش `disk` در `render.yaml` را فعال کنید.

### ۲. اجرا با Docker روی هر سرور یا VPS
```bash
docker build -t jaryan-madar .
docker run -d --name jaryan-madar \
  -p 3001:3001 \
  -e NODE_ENV=production \
  -e VAULT_MASTER_KEY="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")" \
  -v jaryan_madar_data:/app/data \
  jaryan-madar
```

### ۳. اتصال پایگاه داده Supabase (PostgreSQL)
برای ذخیره‌سازی ماندگار ابری (workflows، کلیدهای رمزنگاری‌شده، تاریخچه، KV و سشن‌های مرورگر مجازی):
1. یک پروژه در Supabase بسازید و محتوای فایل [`supabase/schema.sql`](./supabase/schema.sql) را در **SQL Editor** اجرا کنید.
2. دو متغیر زیر را در محیط سرور (`.env` یا داشبورد Render/Docker) قرار دهید:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` *(فقط روی بک‌اند؛ هرگز در مرورگر یا گیت قرار ندهید)*
3. در صورت تنظیم نبودن این دو متغیر، سرور به‌صورت خودکار روی `SQLite` محلی اجرا می‌شود.

---

## امنیت

- فایل‌های `.env`، دیتابیس‌های `*.db` / `*.sqlite` و پوشه‌های `data/`، `dist/` و `node_modules/` در `.gitignore` مسدود شده‌اند.
- هنگام Export یا ارسال خطا به AI تمام توکن‌ها و کلیدهای حساس به‌صورت خودکار با `scrubService` پاکسازی می‌شوند.
