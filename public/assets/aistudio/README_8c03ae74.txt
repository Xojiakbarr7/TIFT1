TIFT AMALIYOT PLATFORMASI — ISHGA TUSHIRISH
===========================================
Bu paketda sayt, Node.js backend va SQLite ma'lumotlar bazasi mavjud.
Bu demo Renderda internet orqali ishlaydi:
https://tift-platform-demo.onrender.com

1. O'RNATISH
- Kompyuterga Node.js 24 yoki undan yangisini o'rnating: https://nodejs.org/
- ZIP faylni to'liq bitta papkaga chiqaring.
- Windows: ISHGA-TUSHIRISH.bat faylini ikki marta bosing.
- Mac/Linux: terminalda ushbu papkaga kiring va `node server.js` deb yozing.
- Server ishga tushganda brauzerda http://localhost:3000 manzilini oching.
- Server oynasini yopmang. To'xtatish uchun Ctrl+C bosing.
- HTML faylni to'g'ridan-to'g'ri ochmang — kirish uchun server kerak.
- `qrcode` paketi kerak. Terminal orqali ishga tushirishdan oldin `npm install --omit=dev` bajaring.

Birinchi ishga tushishda tift.sqlite bazasi shu papkada avtomatik yaratiladi.
Bazani o'chirmang: unda ma'lumotlaringiz saqlanadi. Zaxira nusxa uchun serverni
avval to'xtatib, tift.sqlite faylini nusxalang.

Renderga demo sifatida chiqarish uchun loyiha fayllarini GitHub repozitoriysiga
yuklang. Render Blueprint konfiguratsiya fayli loyiha ildizidagi `render.yaml`.
Blueprint yaratayotganda shu fayl yo'lini ko'rsating.
Demo xizmati internetga ochiq bo'ladi. Renderning doimiy diski ulanmagan bo'lsa,
SQLite bazasi qayta ishga tushirish yoki yangi deploy paytida yo'qolishi mumkin.
Renderning bepul xizmati harakatsizlikda uxlab qoladi; birinchi so'rov sekinroq
ishlashi mumkin.

2. SINOV AKKAUNTLARI
Super administrator: ADM-001 - alohida havola: <sayt manzili>/admin
  (masalan https://tift-platform-demo.onrender.com/admin); bosh sahifada ko'rinmaydi
O'qituvchilar (amaliyot rahbarlari): OQT-001 dan OQT-010 gacha yoki Familiya.Ism
  logini (masalan Nazarov.Alisher)
Tashkilot rahbarlari: TAS-001 dan TAS-010 gacha
Namuna talaba hisoblari: TAL-001 dan TAL-100 gacha (yoki Ism.Familiya logini)
Namuna hisoblarning boshlang'ich paroli: 123456

Talaba loginlari: universitet talaba qo'shganda yoki ro'yxat yuklaganda har
bir talabaga profil ochiladi. Login F.I.Sh.dagi familiya va ismdan tuziladi:
«Tillaboyev Xojiakbar Rustamovich» -> Tillaboyev.Xojiakbar (bir xil ism bo'lsa
oxiriga 2, 3... qo'shiladi). Barcha yangi talabalarning boshlang'ich paroli
123456. Birinchi kirishda talaba majburan o'z parolini o'rnatadi; shundan
keyingina hisobot yuklay oladi. Parolini unutgan talabaning parolini super
administrator «Foydalanuvchilar» bo'limida 123456 ga qaytaradi.

2.1. YANGI IMKONIYATLAR
- Ro'yxatni yuklash: Talabalar -> «Ro'yxatni yuklash». Istalgan jadval fayli:
  Excel (.xlsx, .xls), LibreOffice (.ods), Word (.docx) jadvali, CSV/TXT,
  yoki Excel'dan nusxalab joylashtirilgan jadval. Faqat F.I.Sh. majburiy:
  kafedra va kurs so'ralmaydi, jadvalda nima bo'lsa shu o'tadi; qolgan
  ustunlar (guruh, telefon va h.k.) talaba profilida saqlanadi. Yakunda
  loginlar ro'yxatini CSV qilib yuklab olish mumkin. PDF va eski .doc
  fayldan o'qib bo'lmaydi - jadvalni nusxalab joylashtiring.
- Amaliyot muddati: super administrator umumiy muddatni (qachondan qachongacha,
  necha oy) belgilaydi; biriktirishda alohida talabalarga o'z muddatini
  berish mumkin. Muddatdan tashqari kunlik hisobot qabul qilinmaydi.
- Amaliyot daftarchasi: amaliyot tugagach talaba (shuningdek universitet va
  tashkilot) barcha yuklangan ishlar, baholar va yakuniy natijani bitta
  daftarchaga jamlab oladi: PDF (chop etish), Word (.doc) yoki barcha ilova
  fayllar bilan ZIP.
- Belgilash (Select): talabalar jadvalida katakchalar bilan bir nechta
  talabani belgilab, ularni birdaniga tashkilot va o'qituvchiga biriktirish.
- O'qituvchilar: amaliyot rahbarlari ro'yxati; talabaga rahbar biriktiriladi.
  Har bir o'qituvchiga hisob ochiladi (login Familiya.Ism, parol 123456,
  birinchi kirishda almashtiriladi). O'qituvchi «O'qituvchi kirishi» orqali
  kiradi va faqat o'ziga biriktirilgan talabalarni kuzatadi: holati, kunlik
  hisobotlari va fayllari, baholari, bugun kim yubormagani, yakuniy baho va
  amaliyot daftarchasi. O'qituvchi ma'lumotlarni o'zgartira olmaydi.
- Yakuniy baholash: tashkilot amaliyot oxirida 5 mezon x 20 ball = 100 ball
  bilan baholaydi (86-100: 5, 71-85: 4, 55-70: 3, <55: 2). Universitet
  «Yakuniy baholar» bo'limida natijalarni ko'radi va Excel (CSV) ga yuklaydi.
- Super administrator (cheklovsiz): universitet boshqaruvining hammasi
  (talabalar, ro'yxat yuklash, biriktirish, muddat, natijalar) + talabani
  tahrirlash/o'chirish, so'rovni qabul/rad/o'chirish, tashkilot qo'ygan
  kunlik va yakuniy baholarni qo'yish/o'zgartirish/o'chirish, vazifa berish
  va o'chirish, hisobotni o'chirish, o'qituvchini tahrirlash/o'chirish,
  administrator qo'shish/o'chirish va istalgan hisob parolini tiklash. «Universitet xodimi» roli olib tashlandi.

3. QANDAY SINASH
- Administrator sifatida kiring, Talabalar bo'limidan talabani tanlang va tashkilotga
  so'rov yuboring.
- Chiqib, o'sha tashkilot ID raqami bilan kiring, kelgan so'rovni qabul qiling.
- Talaba qo'shish uchun universitetning Talabalar bo'limidagi «Talaba qo'shish»
  tugmasidan F.I.Sh., kafedra va kursni kiriting. Yangi ID avtomatik beriladi.
- Rad etilgan so'rovni universitet qayta yuborishi mumkin; Talabalar ro'yxatida
  talabani tanlab, rad etilgan tashkilotga qayta so'rov yuboring.
- Tashkilot ochiq turganda yangi so'rovlar avtomatik yangilanadi. Aks holda
  yuqoridagi «Yangilash» tugmasini bosing; kutilayotgan so'rovda «Qabul qilish»
  tugmasi ko'rinadi.
- Talaba ID raqami bilan Kunlik hisobotga kirib, qabul qilingan tashkilotni
  tanlang va kunlik ishni yozib yuboring.
- Tashkilot hisobida Kunlik hisobotlar bo'limini oching: hisobot va biriktirilgan
  fayl shu yerda ko'rinadi. «Tekshirish va baholash» tugmasi orqali baho va
  taqriz kiriting.
- Talaba sahifasini yangilang: yuborilgan hisobot holati va tashkilot qo'ygan
  baho ko'rinadi. Vazifa berish va umumiy baho/taqriz ham Amaliyotchilar
  bo'limidagi «Boshqarish» tugmalaridan ishlaydi.
- TAL-001 dastlab TAS-001 da qabul qilingan, TAL-002 so'rovi esa kutilmoqda.

4. BIR NECHTA QURILMA
Serverni bitta kompyuterda ishga tushiring. Server tarmoq interfeysida tinglaydi;
boshqa qurilmalardan faqat ishonchli tarmoqda foydalaning. Oddiy HTTP parol va
ma'lumotlarni tarmoqda himoyalamaydi.

5. MUHIM XAVFSIZLIK OGOHLANTIRISHI
Bu demo: talabalar, kafedralar va tashkilotlar nomlari namunaviy. Boshlang'ich
parollar umumiy va sahifada ko'rsatilgan. Ochiq Render demosiga hech qachon
haqiqiy shaxsiy ma'lumot kiritmang. Haqiqiy foydalanishdan oldin unikal
parollar va akkauntlarni boshqarish, doimiy ma'lumotlar ombori, xavfsizlik va
zaxiralashni sozlash, serverni himoyalash va mutaxassis tekshiruvi zarur.
