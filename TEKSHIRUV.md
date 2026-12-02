# Qishki ko‘rinish tekshiruvi — 2026-12-02

- `npm test`: 8 unit va 21 Node testi o‘tdi (29 ta); `npm run build` o‘tdi.
- `public/app.js` sintaksisi va HTML elementlarining yopilishi tekshirildi.
- Brauzerda kirish sahifasi, desktop panel, qor tugmasi va qayta ochishda tanlovning
  saqlanishi, dizaynlar bo‘limi, yangi dizayn dialogi, sozlamalar sahifasi tekshirildi.
- 390px kenglikdagi bir xil originli QA iframe’da mobil panel va dizayn dialogi
  ko‘rib chiqildi. Telefonning o‘zida test bajarilmadi.
- Brauzer sinovi faqat mahalliy sinov bot/API/baza bilan bajarildi.
  Test sessiyasi QA serverida yaratildi; haqiqiy login ma’lumotlari ishlatilmadi.
- Qor uchun 22 CSS zarracha, reduced-motion qoidasi, sahifa yashirilganda pauza bor.
- Production backend va Vercel xavfsizlik sozlamalari o‘zgarmadi.
  QA serveri/iframe yoki sinov sessiyasi tayyor arxivga kiritilmadi.
- Jonli Vercel saytiga ushbu yangilanish hali joylanmadi.

Quyida oldingi v4 backend tekshiruvining tarixiy hisoboti saqlangan.

---

# Bayram bot + admin sayt v4.0 — 2026-12-02

## Natijalar

- Node.js 22.23.5 va 24.22.3: 8 unit + 21 Node testi, jami **29 test o‘tdi**.
  Bekor qilingan yoki muvaffaqiyatsiz test yo‘q.
- Haqiqiy MongoDB 7.0.24 bilan **2 qo‘shimcha integratsiya testi o‘tdi**:
  saqlash, lease, javobi yo‘qolgan yozish, eskirgan holatdan yozish himoyasi;
  bir vaqtda 6 Telegram update, parallel admin sozlamasi va yangi foydalanuvchi.
  HTTP javobidan keyin baza egallashi bo‘shatilgani tekshirildi.
- Har HTTP so‘rovda yangi ilova/baza konteksti bilan login, cookie, CSRF,
  saqlanadigan login urinishlari cheklovi, logout, webhook maxfiy headeri tekshirildi.
- Telegram klienti mahalliy HTTP imitatoriga ulandi: /start, til, dizayn, ism,
  JPEG/PNG, yangi dizayn, takroriy update’ni bostirish va saqlangan statistika.
- Admin paneldagi Telegram’ni ulash/holat tugmalari webhook sozlamalarini yubordi.
- Xabar tarqatish 12 qabul qiluvchini 10+2 bo‘lakda bajardi; so‘rovlar oralig‘ida
  fon xabarlari yuborilmadi va navbat saqlanib qoldi.
- Chromium/Playwright, 1440px desktop va 390px mobil: login, dizayn yuklash,
  preview, saqlash, sozlamalar, Telegram ulash/holat, foydalanuvchilar, tarix,
  logout. JS/CSP xatosi va gorizontal sahifa chiqishi kuzatilmadi.
- Node.js 22 va 24’da `npm run build` o‘tdi; haqiqiy native JPEG yaratildi.
  `npm run test-render`: 36 JPEG. `npm audit --omit=dev`: 0 ma’lum zaiflik.
- Vercel Node File Trace: 666 fayl, taxminan 44.4 MiB, 0 parser xatosi;
  MongoDB drayveri, Linux native renderer, font va rasmlar mavjud.
  Ixtiyoriy boshqa platforma/qo‘shimcha drayverlar bo‘yicha ogohlantirishlar bor.
  Maxfiy sozlamalar function trace’ga kirmaydi.

## Sinov chegarasi

Sinovlar Linux’da bajarildi. Haqiqiy Vercel hisobiga deploy, foydalanuvchining
Atlas bazasi va haqiqiy Telegram xabar almashuvi bu tekshiruvda bajarilmadi.
Telegram so‘rovlari mahalliy imitatorga yuborildi; jonli foydalanuvchilarga
xabar yuborilmadi. Hostingdagi yakuniy tekshiruv README’da ko‘rsatilgan.

Vercel’da bot webhook orqali ishlaydi; doimiy polling yoki alohida Render serveri
kerak emas. Ommaviy xabar yuborilganda panelning tarqatish bo‘limini ochiq tutish
kerak; oddiy bot funksiyalari panel yopiq bo‘lsa ham ishlaydi.

Kod arxivida haqiqiy `.env`, maxfiy admin sozlamalari, `node_modules`, faol baza
va loglar yo‘q. Maxfiy sozlamalar alohida arxivda, faqat Vercel Environment uchun.
