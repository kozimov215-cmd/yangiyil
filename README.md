# Yangi yil tabrik boti — Render + Supabase

Mavjud uch tilli (uz/en/ru) bot, 4 ta dizayn, 3 ta shrift va admin panel saqlangan.
Node.js 22 va Docker orqali ishlaydi. Supabase PostgreSQL foydalanuvchilar, tillar,
bloklar, limitlar, sozlamalar va statistikani saqlaydi.

## 1. Supabase

1. Supabase loyihasini yarating.
2. **Connect → Session pooler → URI** ni tanlang. Port **5432** bo‘lsin.
3. `[YOUR-PASSWORD]` o‘rniga baza parolini yozing. Paroldagi maxsus belgilarni
   URL-encode qiling (`@` → `%40`, `#` → `%23`, `%` → `%25`).
4. Tayyor URI Render’dagi **DATABASE_URL** bo‘ladi. Bu anon yoki service_role API kaliti emas.

Misol (haqiqiy hostni o‘z loyihangizdan nusxalang):

```env
DATABASE_URL=postgresql://postgres.PROJECT_REF:ENCODED_PASSWORD@POOLER_HOST:5432/postgres
```

Bot birinchi ishga tushganda `private.ny_state` jadvalini o‘zi yaratadi.
SQL Editor’da qo‘lda SQL bajarish shart emas. PostgreSQL egasi huquqlari kerak.
Jadval private schema ichida, RLS yoqilgan va anon/authenticated uchun schema yopiq.
Oddiy brauzer klientiga bu baza parolini bermang.
TLS sertifikat tekshiruvi yoqilgan. Agar sertifikat xatosi chiqsa Supabase’ning
ishonchli CA sertifikatini `DATABASE_CA_CERT` ga to‘liq PEM sifatida kiriting.
Tekshirishni o‘chirmang. Transaction pooler (6543) mos emas.

## 2. Render — Docker Web Service

1. ZIPni oching. `ny` ichidagi fayllarni GitHub repository ildiziga yuklang.
   `.env`, `node_modules`, `logs` va shaxsiy `data/db.json` faylini ochiq repo’ga yuklamang.
2. Render’da **New → Web Service** orqali repository’ni tanlang.
3. Runtime: **Docker**. Agar repository’da `ny/` papkasi saqlangan bo‘lsa Root Directory: `ny`.
4. Health Check Path: `/healthz`. Instance soni: **1**.
5. Environment bo‘limida quyidagilarni kiriting:

| Kalit | Qiymat |
|---|---|
| BOT_TOKEN | BotFather tokeni |
| ADMIN_IDS | O‘zingizning raqamli Telegram ID; bir nechtasi vergul bilan |
| DATABASE_URL | Supabase Session pooler URI |
| WEBHOOK_SECRET | Kamida 32 ta tasodifiy harf/raqam; `_` va `-` ham mumkin |
| TZ_OFFSET_HOURS | 5 |

Secret yaratish: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
`PORT` va `RENDER_EXTERNAL_URL` Render tomonidan beriladi. `WEBHOOK_URL` kiritish shart emas.
Docker build va start buyruqlarini bajaradi; qo‘lda npm build yozish kerak emas.
Oldingi Termux/kompyuterdagi botni to‘xtating, keyin Deploy qiling.
Telegram’da `/start` va admin hisobidan `/admin` ni sinang.

Muqobil: Render **New → Blueprint** bilan `render.yaml` ni ishlating.
Blueprint `starter` (pullik) rejasini belgilaydi va webhook secret yaratadi.
Bepul tarifni xohlasangiz Web Service oynasida Free tanlang yoki YAMLdagi plan’ni free qiling.
Render Free 15 daqiqa kiruvchi trafik bo‘lmasa uxlaydi; webhook uni uyg‘otadi,
ammo birinchi javob kechikishi mumkin. Doimiy ishlash uchun pullik instance ma’qul.

## 3. Eski ma’lumotlarni ko‘chirish

ZIP ichidagi asl `data/db.json` saqlangan. Baza bo‘sh bo‘lganda import qilish uchun
`IMPORT_LOCAL_DATA=true` qo‘ying. Faqat o‘zingizga tegishli yopiq repository orqali olib o‘ting.
Import faqat jadvalda hali yozuv bo‘lmasa bajariladi; mavjud Supabase ma’lumotlarini
almashtirmaydi. Birinchi muvaffaqiyatli ishga tushishdan keyin flagni olib tashlang.
Import qilmasangiz yangi baza bo‘sh foydalanuvchilar ro‘yxati bilan boshlanadi.

## 4. Ishlash chegaralari

- Bu mavjud bot uchun bitta instance’li yechim: holat PostgreSQL’da JSONB snapshot
  sifatida saqlanadi. Alohida users jadvali yoki gorizontal masshtablash yo‘q.
- Bazadagi advisory lock ikkinchi nusxaning yozishini cheklaydi. Rolling deploy paytida
  yangi nusxa eski nusxa yopilishini 90 soniyagacha kutadi. `/healthz` server tirikligini,
  `/readyz` esa bot va baza tayyorligini ko‘rsatadi.
- O‘zgarishlar 500 ms kechiktirib saqlanadi; normal SIGTERM/SIGINT da flush kutiladi.
  Kutilmagan keskin uzilishda oxirgi saqlanmagan o‘zgarishlar yo‘qolishi mumkin.
  Baza yozuvi ishlamasa bot xato bilan to‘xtaydi, yashirincha lokal rejimga o‘tmaydi.
- Ism kiritish bosqichi, oxirgi tayyor rasm va adminning vaqtinchalik suhbat holati
  xotirada: restartdan keyin foydalanuvchi `/start` dan qayta boshlaydi.
- Webhook Telegram secret header bilan tekshiriladi. Telegram takror yuborgan update
  aynan bir marta bajarilishi kafolatlanmaydi. Broadcast restartdan keyin avtomatik davom etmaydi.

## 5. Lokal tekshirish

```bash
npm ci
npm test
npm run test-render
npm start
```

Lokal `.env` uchun `.env.example` dan nusxa oling. DATABASE_URL va WEBHOOK_URL bo‘sh bo‘lsa
lokal JSON + polling rejimi ishlaydi. Render’da DATABASE_URL majburiy.

Tekshirildi: eski 8 unit test, HTTP webhook testlari, Supabase adapterining mock orqali
saqlash/qayta yuklash testi va rasm generatsiyasi. Haqiqiy Telegram tokeni va Supabase
URI berilmagani uchun jonli ulanish va Render deploy bajarilmagan.

Rasmiy manbalar:
- https://render.com/docs/web-services
- https://render.com/docs/free
- https://supabase.com/docs/guides/database/connecting-to-postgres
