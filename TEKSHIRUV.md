# MongoDB v3.0.0 tekshiruvi — 2026-12-01

- `npm test`: 8 unit + 15 Node test = 23 muvaffaqiyatli test. Bekor bo‘lgan test yo‘q.
- Haqiqiy MongoDB 7.0.24 serverida qo‘shimcha 2 integratsiya testi o‘tdi:
  yozish/o‘qish, qayta ulanish, qayta ishga tushish, ikki nusxa o‘rtasida egallash,
  javobi yo‘qolgan yozishni tiklash, eski holat bilan yozishni rad etish, hajm chegarasi;
  shu baza bilan botning to‘liq HTTP oqimi.
- Telegram JS klienti mahalliy sinov HTTP serveriga ulandi: start, til, dizayn, ism,
  rasm yuborish xatosidan so‘ng retry, takroriy update, PNG, admin huquqlari, restart.
  Ikkinchi kartochkadan keyin eski tugma aynan birinchi PNG faylini yuborishi tekshirildi.
- Polling offset faqat ishlov va saqlashdan so‘ng o‘zgarishi tekshirildi.
- Webhook maxfiy kaliti, readiness, noto‘g‘ri/kattaligi cheklangan so‘rov, ishlovdan
  keyingi HTTP javob, HTTP socket yopilishi va cheklangan kutish tekshirildi.
- Baza uzilishida tayyorlikni o‘chirish, JSON’ga yashirin o‘tmaslik, buzilgan lokal
  faylni saqlab qolish, konfiguratsiya/TLS tekshiruvlari o‘tdi.
- Testlar ichida jarayonni SIGTERM bilan o‘ldirish olib tashlandi: startup testi
  ilovaning start/stop funksiyalarini bir jarayonda chaqiradi.
- `npm run test-render`: 4 dizayn × 3 til × 3 ism = 36 ta JPEG yaratildi.
- `npm audit --omit=dev`: tekshiruv paytida 0 ta ma’lum zaiflik.

Muhit: Linux, Node.js 24. Dockerfile Node.js 22’dan foydalanadi.
Windows kompyuterida, haqiqiy Telegram/Atlas hisobida yoki Render’da jonli deploy
bajarilmadi; Docker image build ham bajarilmadi. Testlar bunday tekshiruv o‘rnini
bosmaydi. Haqiqiy xizmatlaringizga hech qanday yozish amalga oshirilmagan.

Yakuniy ZIP’da haqiqiy `.env`, `node_modules`, faol `data` va loglar yo‘q.
Asl loyihadan saqlangan foydalanuvchi zaxirasi `backup/db.json`da.
