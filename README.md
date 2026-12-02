# Qishki admin panel — v4.1

Ishlayotgan v4 botingiz uchun qishki ko‘rinish tayyor. O‘rnatish: `QISHKI-YANGILANISH.md`.
Faqat `public/index.html`, `public/app.js`, `public/style.css` yangilanadi.

# Bayram bot + admin sayt — bitta Vercel loyiha, v4.0

**Bot ham, admin sayt ham shu `bayram-bot` papkasidan Vercel’da ishlaydi. Render kerak emas.**
MongoDB avvalgidek ma’lumotlarni saqlaydi. Alohida `admin-site`, boshqa server manzili,
`BOT_API_URL` yoki proxy kaliti kerak emas.

## Vercel’ga joylash

1. `bayram-bot` papkasidagi kodni GitHub repozitoriyga yuklang.
   `.env`, `private-settings`, `node_modules`, `data`, `backup` va loglarni yuklamang.
2. Vercel’da repozitoriyni import qiling:
   - Framework Preset: **Other**
   - Root Directory: **`package.json` turgan papka**. Repo ichiga fayllarni to‘g‘ridan-to‘g‘ri
     yuklasangiz `.`; `bayram-bot` papkasi bilan yuklasangiz `bayram-bot`.
   - Node.js: **22.x**. Build/Output/Install qiymatlari `vercel.json`da tayyor.
3. Shu bitta Vercel loyiha → Environment Variables → **Production** uchun:

| Kalit | Qiymat |
|---|---|
| `BOT_TOKEN` | Ishlayotgan Telegram botingizning amaldagi tokeni |
| `ADMIN_IDS` | Telegram’dagi raqamli admin ID’ingiz |
| `MONGODB_URI` | Avval ishlagan to‘liq MongoDB Atlas URI |
| `MONGODB_DB` | `newyear_bot` — eski baza nomini o‘zgartirmang |
| `ADMIN_USERNAME` | `kozimovx` |
| `ADMIN_PASSWORD_HASH` | Maxfiy sozlamalar arxividagi tayyor qiymat |
| `ADMIN_SESSION_SECRET` | Maxfiy sozlamalar arxividagi tayyor qiymat |

4. **Deploy** bosing. System Environment Variables yoqilgan bo‘lsin.
5. Eski Render botini **to‘xtating / suspend qiling**, lekin hozircha o‘chirmang.
   Eski bot bazani band qilgan bo‘lsa, 60 soniyagacha kutib qayta urinib ko‘ring.
6. Vercel’ning asosiy production saytini oching va login qiling.
   Login: **kozimovx**, parol: siz bergan parol (**oxiridagi nuqta bilan**).
7. **Sozlamalar → Telegram’ni ulash** tugmasini bosing va tasdiqlang.
8. Telegram’da `/start` → til → dizayn → ism orqali kartochka yarating.
   Saytdan dizayn qo‘shib ham tekshiring. Hammasi ishlagach, eski Render xizmatini o‘chirish mumkin.

### Muhim sozlamalar

- `APP_URL` odatda kerak emas: saytning asosiy manzili `VERCEL_PROJECT_PRODUCTION_URL`dan olinadi.
  Agar “APP_URL kiriting” xatosi chiqsa, `APP_URL=https://sizning-saytingiz.vercel.app`
  qo‘shing va redeploy qiling. So‘ng “Telegram’ni ulash”ni qayta bosing.
- `/api/telegram` Telegram uchun internetdan ochiq bo‘lishi kerak.
  Production domenini Vercel login/dev-password devori ortiga qo‘ymang. Admin
  ma’lumotlarini ilovaning o‘z login himoyasi yopadi; webhook esa maxfiy header bilan tekshiriladi.
- Atlas **Network Access** Vercel’dan ulanishga ruxsat berishi kerak. Oldingi Render
  IP manzillariga ruxsatning o‘zi yetmaydi. Oddiy Vercel chiqish IP manzillari
  o‘zgarishi mumkin; IP cheklovli Atlas ishlatsangiz Vercel tarmoq/Static IP sozlamasini moslang.
  Ulanish paroli Database User paroli bo‘lishi kerak, Atlas saytining login paroli emas.
- `WEBHOOK_SECRET` ixtiyoriy: kiritilmasa bot tokenidan xavfsiz qiymat hosil qilinadi.
- Eski `BOT_API_URL`, `ADMIN_PROXY_SECRET`, `BOT_MODE`, `WEBHOOK_URL` bu deploy uchun kerak emas.
- Maxfiy `VERCEL.env` faylini GitHub’ga yuklamang. U faqat hosting Environment’ga nusxalash uchun.

## Nimalar ishlaydi?

- Telegram: 4 tayyor dizayn, o‘zbek/rus/ingliz tillari, ism yozish, lotin/kirill, JPEG/PNG.
- Yopiq sayt: statistika, foydalanuvchi qidiruvi va bloklash, sozlamalar, xatolar va tarix.
- Dizayn qo‘shish: PNG/JPEG fon yuklash, 3 tildagi nom, ism X/Y joyi, rang, shrift,
  kattalik va maksimal en; haqiqiy bot renderida oldindan ko‘rish, saqlash/tahrirlash/o‘chirish.
- Rasm va dizaynlar MongoDB’da: Vercel vaqtinchalik diskiga bog‘liq emas.
- Botni Telegram bilan ulash va webhook holatini tekshirish — saytdagi tugmalar orqali.

## Ommaviy xabarlar

**Xabar tarqatish bo‘limini yuborish tugaguncha ochiq qoldiring.** Vercel’da cheksiz fon
jarayonini ishlatmaslik uchun har so‘rovda ko‘pi bilan 10 qabul qiluvchi qayta ishlanadi.
Sayt keyingi bo‘lakni so‘rab turadi. Oynani yopish navbatni o‘chirmaydi: shu bo‘limni
qayta ochganda MongoDB’da saqlangan joyidan davom etadi. “To‘xtatish” butun navbatni to‘xtatadi.
Botning oddiy kartochka funksiyalari admin sayti yopiq bo‘lsa ham ishlaydi.

Telegram’dagi `/broadcast` va tegishli tugma saytga yo‘naltiradi. Ushbu versiyada
saytdan oddiy matnli ommaviy xabar yuboriladi; Telegram’dagi eski cheksiz fon tarqatishi
Vercel’da ishlatilmaydi. Telegram xabarni qabul qilib, javobi yo‘qolsa takrorni mutlaq
istisno qilib bo‘lmaydi.

## Texnik tuzilish

- `public/`: admin saytning HTML/CSS/JS fayllari.
- `api/admin.js`: shu loyiha ichidagi himoyalangan admin API.
- `api/telegram.js`: Telegram webhook.
- `serverless-api.js`: har so‘rov uchun holatni yuklash, ishlov, saqlash va lease’ni bo‘shatish.
- `app.js`: bot komandalar va kartochkalar oqimi.
- `mongo-store.js`, `db.js`: MongoDB atomar holati, tahrir navbati va eskirgan yozishdan himoya.
- `canvas-runtime.js`: Vercel uchun tayyor native Skia renderer (`@napi-rs/canvas`).
- `vercel.json`: bitta loyiha, ikki API, public fayllar va font/rasmlarni function bundle’ga qo‘shish.

Bot doimiy polling serverini ishga tushirmaydi. Telegram xabar kelganida webhook’ni
chaqiradi. HTTP javobi ishlov va saqlash tugaganidan keyin qaytariladi.
Bir vaqtdagi so‘rovlar MongoDB’dagi qisqa egallash orqali navbatlanadi; har so‘rov
eng yangi holatni o‘qiydi. Jarayon o‘lsa egallash muddati tugaydi, Telegram muvaffaqiyatsiz
so‘rovni keyin qayta yuborishi mumkin.

Mavjud `newyear_bot` bazasi va ayni bot tokeni ishlatilsa foydalanuvchilar, statistikalar
hamda qo‘shimcha dizaynlar qoladi. Bazani tozalamang va botning state ID’sini o‘zgartirmang.

## Chegaralar

- Bitta bot holati 12 MiB gacha; 8 qo‘shimcha dizayn. Katta auditoriya uchun yozuvlarni
  alohida kolleksiyalarga ajratish kerak. Ushbu versiya kichik bot uchun moslangan.
- Yuklanadigan rasm: PNG/JPEG, 2 MB gacha, kamida 200×200, ko‘pi bilan 4096 tomon va 8 MP.
  Server eng uzun tomonini 1600px gacha kichraytiradi; shaffof fon oq rangga aylanadi.
- Bir fon uchala tilda ishlaydi; fon ichidagi yozuvlar avtomatik tarjima qilinmaydi.
- Vercel/Telegram/Atlas’ning reja va tarmoq cheklovlari qoladi; mutlaq uzluksizlik va’da qilinmaydi.
- Foydalanuvchi tokeni yoki paroli frontendga berilmaydi. Login xeshi scrypt; cookie
  HttpOnly/Secure/SameSite; CSRF, sessiya muddati va bazada saqlanadigan urinish cheklovi bor.

## Mahalliy tekshirish

Node.js 22 LTS bilan:

```powershell
npm ci --include=optional
npm run build
npm test
npm start
```

Mahalliy sayt: `http://127.0.0.1:3000`. `.env`da haqiqiy sozlamalar bo‘lishi kerak.
Mahalliy saytni ochish Telegram webhook’ini avtomatik ko‘chirmaydi.
Telegram botni internet orqali ishlatish uchun Vercel’ga deploy qiling va paneldan ulang.

`npm run test-render` — 36 ta namunaviy JPEG.
`npm run diagnose` — MongoDB ulanishi (parol chiqarilmaydi).
`npm run admin-password` — yangi parol uchun scrypt xeshi, terminalda yashirin kiritish.
`npm run test:mongodb` — `MONGODB_TEST_URI` bilan alohida test bazalarida real MongoDB sinovi.

Rasmiy manbalar:
- https://vercel.com/docs/functions/runtimes/node-js
- https://vercel.com/docs/environment-variables/system-environment-variables
- https://core.telegram.org/bots/api#setwebhook
- https://github.com/Brooooooklyn/canvas
