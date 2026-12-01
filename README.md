# Yangi yil tabrik boti — MongoDB v3.0.0

Node.js 22+; Telegram; MongoDB Atlas. 4 dizayn, o‘zbek/rus/ingliz tillari,
lotin/kirill, JPEG/PNG, statistika, majburiy obuna va Telegram admin paneli.
Supabase/PostgreSQL endi kerak emas. `DATABASE_URL` ishlatilmaydi.

## Windows: eng oson ishga tushirish

1. Eski botni `Ctrl+C` bilan to‘xtating. Eski papkangizning zaxira nusxasini saqlang.
2. ZIP ichidagi `newyear-bot` fayllarini loyiha papkangizga ko‘chiring. O‘zingizdagi
   `.env` va `data` papkasini o‘chirmang. ZIP faol `.env` yoki `data/db.json`ni bosib yozmaydi.
3. `SETUP.cmd`ni ikki marta bosing. Kutubxonalar o‘rnatiladi, `.env` Notepad’da ochiladi.
4. `.env`da quyidagi uch qiymatni to‘ldiring va saqlang:

```dotenv
BOT_TOKEN=BOTFATHER_BERGAN_TOKEN
ADMIN_IDS=SIZNING_TELEGRAM_RAQAMLI_ID
MONGODB_URI=ATLASDAN_OLINGAN_TOLIQ_ULANISH_MANZILI
```

5. `START.cmd`ni oching. Telegram’da botga `/start`, admin panel uchun `/admin` yuboring.
   Bir tokenli botni kompyuter va Render’da bir vaqtda ishlatmang.

PowerShell yoki CMD orqali xuddi shu ish:

```powershell
cd D:\newyear-bot
.\SETUP.cmd
.\START.cmd
```

Oddiy npm buyruqlari ham mavjud: `npm ci`, `npm test`, `npm run diagnose`, `npm start`.
`npm test` haqiqiy bot tokeni yoki Atlas manzilini talab qilmaydi.

## MongoDB Atlas: bir marta sozlash

1. Atlas’da cluster yarating yoki mavjud cluster’dan foydalaning.
2. **Database Access / Database Users** bo‘limida database foydalanuvchisi yarating.
   `newyear_bot` bazasiga `readWrite` huquqi bering. Bu Atlas saytiga kirish parolingiz emas.
3. **Network Access / IP Access List** ro‘yxatiga bot ishlaydigan kompyuteringizning
   tashqi IP manzilini qo‘shing. Render uchun xizmatning **Connect → Outbound**
   qismida berilgan barcha chiqish IP/CIDR diapazonlarini ham qo‘shing.
4. **Connect → Drivers → Node.js** orqali URI’ni nusxalang; undagi parol joyini
   database foydalanuvchisining paroli bilan almashtiring. Maxsus belgilar URL-encode
   qilinishi kerak, masalan `@` → `%40`, `#` → `%23`.
5. URI’ni `.env`dagi `MONGODB_URI`ga yozing. Standart baza nomi `newyear_bot`.

URI ko‘rinishi (bu haqiqiy ulanish manzili emas):

```dotenv
MONGODB_URI=mongodb+srv://USER:ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=newyear_bot
```

Token va URI’ni GitHub’ga yoki chatga yubormang. Ulanishni tekshirish: `npm run diagnose`.
Bu buyruq parolni chiqarmaydi va bazadagi ma’lumotni o‘zgartirmaydi.

## Render’da ishlatish

`render.yaml` Docker Web Service, bitta instance va **pullik Starter** tarifiga tayyorlangan.
Bu fayl hech qanday xizmatni avtomatik sotib olmaydi yoki deploy qilmaydi.

1. Loyiha fayllarini GitHub repozitoriyga yuklang (`.env`, `node_modules`, `data`,
   `backup` va loglarni yuklamang).
2. Render’da repo bilan **Blueprint** yarating yoki **Web Service → Docker** tanlang.
3. Environment’ga `BOT_TOKEN`, `ADMIN_IDS`, `MONGODB_URI`, `MONGODB_DB=newyear_bot`,
   `BOT_MODE=auto` kiriting. Eski `DATABASE_URL` va `STORAGE_MODE=json`ni olib tashlang.
   Oldingi, boshqa xizmatga tegishli `WEBHOOK_URL`ni ham olib tashlang.
4. Atlas Network Access’da Render chiqish IP diapazonlariga ruxsat bering.
5. Bitta instance bilan deploy qiling. Health check: `/healthz`.
   Webhook manzili Render bergan `RENDER_EXTERNAL_URL`dan avtomatik olinadi.

`/healthz` jarayon tirikligini, `/readyz` esa baza va Telegram tayyorligini bildiradi.
MongoDB vaqtincha uzilsa, webhook 503 qaytaradi; tayyor bo‘lmaganda update saqlanmasdan
200 qaytarilmaydi. Ulanish tiklanganda ish davom etadi. Noto‘g‘ri parol yoki buzilgan
konfiguratsiya esa aniq xato bilan to‘xtaydi — buni kod bilan tuzatib bo‘lmaydi.

**Render Free** kiruvchi trafik 15 daqiqa bo‘lmasa uxlaydi. Uzluksiz ishlash uchun
uyquga ketmaydigan tarif kerak; kod hostingning bu cheklovini bekor qilmaydi.
Hech bir tarif tarmoq uzilishi yoki texnik xizmatlardan mutlaq himoya bermaydi.

## Eski ma’lumotlar

- `data/db.json` mavjud bo‘lsa, bo‘sh MongoDB holatiga birinchi ishga tushishda import qilinadi.
- MongoDB’da ushbu botning ma’lumoti mavjud bo‘lsa, u ustuvor; eski JSON uni bosib yozmaydi.
- Arxivdagi `backup/db.json` — dastlab taqdim etilgan loyihangizning zaxirasi.
  `SETUP.cmd` uni faqat faol `data/db.json` bo‘lmasa ko‘chiradi.
- Render’ga o‘tishdan oldin shu MongoDB bilan kompyuterda bir marta botni ishga tushiring;
  import tugagach kompyuterdagi botni to‘xtating. Shunda Render ham shu ma’lumotni ko‘radi.
- Faqat eski Supabase’da qolgan yozuvlar avtomatik ko‘chirilmaydi: buning uchun alohida
  eksport kerak. Bu versiya Supabase’ga ulanmaydi.

## Ishlash tartibi va chegaralar

- `BOT_MODE=auto`: kompyuterda polling, Render Web Service’da webhook.
  Boshqa hostingda webhook uchun `BOT_MODE=webhook` va HTTPS `WEBHOOK_URL` kiriting.
- Polling offset ishlov va saqlash tugagandan keyin siljiydi. Oxirgi 5000 update ID saqlanadi.
- MongoDB yozishlari navbat bilan bajariladi; server vaqti bilan 60 soniyalik egallash
  muddati boshqa nusxaning eski holatni yozib yuborishidan saqlaydi.
- Baza uzilganda lokal JSON’ga yashirin o‘tish yo‘q. `STORAGE_MODE=json` faqat mahalliy
  ishlab chiqish/test uchun; Render’da rad etiladi.
- Foydalanuvchilar, sozlamalar, statistika va sessiyalar bitta atomar MongoDB hujjatida
  saqlanadi. Bu kichik, bir instance’li bot uchun; holat 12 MiB chegaraga yetsa yozish
  to‘xtatiladi. Katta auditoriya uchun kolleksiyalarni ajratish kerak.
- Eski kartochka tugmasi o‘sha kartochkani qaytaradi. Tugmalar 1 soat, ism kiritish
  holati 30 daqiqa saqlanadi. Kartochka tarixida ko‘pi bilan 2000 yozuv bor.
- Ommaviy xabar yuborish restartdan keyin avtomatik davom etmaydi.
- Telegram yuborishni qabul qilib, javobi tarmoqda yo‘qolgan holatda takroriy yuborishni
  mutlaq istisno qilib bo‘lmaydi; update ID himoyasi muvaffaqiyatli saqlangan ishlovlarni qamraydi.

## Tekshiruvlar

```powershell
npm test
npm run test-render
npm run diagnose
```

Qo‘shimcha haqiqiy MongoDB integratsiya testlari (alohida TEST serveridan foydalaning):

```powershell
$env:MONGODB_TEST_URI='mongodb://127.0.0.1:27017'
npm run test:mongodb
```

Bu testlar `ny_storage_test_*` va `ny_app_test_*` nomli vaqtinchalik bazalar yaratadi.
`ny_storage_test_*` bazasi test oxirida o‘chiriladi; `ny_app_test_*` bazasini ham testdan
so‘ng o‘chirishingiz mumkin. Ishlab turgan bazaning URI’sidan test uchun foydalanmang.
Batafsil natija: `TEKSHIRUV.md`.

Rasmiy qo‘llanmalar:
- https://www.mongodb.com/docs/atlas/connect-to-database-deployment/
- https://render.com/docs/outbound-ip-addresses
- https://render.com/docs/free
