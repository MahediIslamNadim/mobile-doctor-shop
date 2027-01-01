# Mobile Doctor — Shop Management System (Ubuntu VPS Edition)

**Mobile Doctor** (Kodomchal Bazar, Austagram, Kishoreganj) — দোকানের রিপেয়ার জব, ৪-স্তরের ওয়ারেন্টি ভেরিফিকেশন, পার্টস ইনভেন্টরি, ক্যাশবুক (আয়-ব্যয়), বাকি পাওনা, ফটো প্রুফ এবং খাতভিত্তিক বাজেট ও মাইক্রোস্কোপ ফান্ড ম্যানেজমেন্ট ওয়েব অ্যাপ্লিকেশন।

## মূল ফিচারসমূহ
- **সম্পূর্ণ সেলফ-হোস্টেড (Ubuntu VPS, Docker ছাড়া):** কোনো ক্লাউড কোটা বা Firebase লিমিট নেই। সব ডেটা VPS-এর `./data/mobile-doctor-db.json` ফাইলে অ্যাটমিকভাবে সেভ হয় এবং প্রতিদিন অটোমেটিক ব্যাকআপ (`./data/backups/`) তৈরি হয়।
- **একক মালিকের পাসওয়ার্ড লক:** `.env.local`-এর `OWNER_PASSWORD` এবং `HttpOnly` সাইনড কুকি সেশন দিয়ে সুরক্ষিত।
- **৪-স্তরের ওয়ারেন্টি যাচাই (IMEI ছাড়াও কাজ করবে):** `seal_code` (ডিফল্ট জব ID), কাস্টমারের ফোনের শেষ ৪ ডিজিট + মডেল সার্চ, ডেলিভারি তারিখ-লকড ওয়ারেন্টি কাউন্টডাউন, এবং VPS-এ ড্যামেজ প্রুফ ছবি আপলোড + WhatsApp / 58mm-80mm প্রিন্ট রিসিপ্ট।
- **পার্টস ইনভেন্টরি ও লো-স্টক অ্যালার্ট:** ডিসপ্লে, ব্যাটারি, চার্জিং আইসি ও অ্যাক্সেসরিজের স্টক হিসাব, জব তৈরিতে পার্টস সিলেক্ট করলে অটো স্টক ডিডাকশন, ড্যাশবোর্ডে লো-স্টক সতর্কতা এবং UTF-8 CSV এক্সপোর্ট।
- **ক্যাশবুক ও মাইক্রোস্কোপ ফান্ড:** মোট আয় থেকে পার্টস, মাইক্রোস্কোপ/টুলস ফান্ড, দোকান ভাড়া, ব্যক্তিগত খরচ ও জরুরি ফান্ডের শতকরা ভাগ ও নিরাপদ খরচ লিমিট।
- **ডার্ক মোড ও প্রিন্ট সংরক্ষণ:** হেডার, লগইন ও সেটিংস থেকে Light / Dark / System থিম সুইচ, আর থার্মাল ৫৮মিমি/৮০মিমি ও A4 প্রিন্ট সবসময় সাদা কাগজে পরিষ্কার প্রিন্ট হয়।
- **IMEI Luhn ভ্যালিডেটর ও ডুপ্লিকেট ডিভাইস গার্ড:** জব ফর্মে বাংলা/ইংরেজি ডিজিটসহ লাইভ ১৫-ডিজিট IMEI চেকসাম যাচাই, ১৪ ডিজিটে ১-ক্লিক চেক-ডিজিট যোগ, এবং একই IMEI-এর পূর্ববর্তী জব সতর্কতা।

## Ubuntu VPS-এ প্রথমবার ডিপ্লয় করার কমান্ড (Docker ছাড়া)

```bash
# ১. রিপোজিটরি ক্লোন করুন (শুধু প্রথমবার)
git clone https://github.com/MahediIslamNadim/mobile-doctor-shop.git /opt/mobile-doctor-shop
cd /opt/mobile-doctor-shop

# ২. অটো সেটআপ স্ক্রিপ্ট চালান (Node.js + build + systemd + Nginx)
chmod +x deploy/setup-ubuntu.sh
sudo ./deploy/setup-ubuntu.sh
```

সেটআপ চলাকালীন আপনার পছন্দের **`OWNER_PASSWORD`** চাইলে সেটি দিয়ে দিন। এরপর ব্রাউজারে `http://YOUR_VPS_IP/` খুললেই অ্যাপ চলে আসবে।

## GitHub থেকে VPS-এ কোড আপডেট করার নিয়ম (ডাটা না হারিয়ে)

ভবিষ্যতে GitHub-এ কোনো পরিবর্তন করলে নতুন করে `git clone` করবেন না।

### পদ্ধতি ১: ওয়ান-কমান্ড সেফ আপডেটার (প্রস্তাবিত — অটো ব্যাকআপসহ)
```bash
sudo bash /opt/mobile-doctor-shop/deploy/update-vps.sh
```
এই স্ক্রিপ্টটি আপডেটের আগে নিজেই `./data/backups/pre-update-*.json` ব্যাকআপ তৈরি করে, `git pull --ff-only`, `npm install`, `npm run build` চালায় (বিল্ড ফেইল করলে সার্ভিস রিস্টার্ট করে না), এবং সব ঠিক থাকলে `mobile-doctor` সার্ভিস রিস্টার্ট করে হেলথ চেক দেখায়।

### পদ্ধতি ২: ম্যানুয়াল ৪টি কমান্ড
```bash
cd /opt/mobile-doctor-shop
git pull origin main
npm install && npm run build
sudo systemctl restart mobile-doctor
```

> **ডাটা নিরাপত্তা নোট:** `.gitignore`-এ `/data/` এবং `.env.local` বাদ দেওয়া আছে। তাই `git pull` করলে আপনার দোকানের ডেটাবেজ (`./data/mobile-doctor-db.json`), ডেইলি ব্যাকআপ (`./data/backups/`), আপলোড করা ছবি (`./data/uploads/`), বা পাসওয়ার্ড কখনোই মুছবে না।

## VPS ডায়াগনস্টিক ও সেফ ডেটাবেজ রিস্টোর
```bash
# সার্ভিস, পারমিশন, ব্যাকআপ, ডিস্ক ও /api/health যাচাই
sudo bash /opt/mobile-doctor-shop/deploy/check-vps.sh

# ব্যাকআপ স্ন্যাপশট তালিকা দেখা ও নির্দিষ্ট স্ন্যাপশট রিস্টোর করা
sudo bash /opt/mobile-doctor-shop/deploy/restore-vps.sh
sudo bash /opt/mobile-doctor-shop/deploy/restore-vps.sh <snapshot-filename.json>
```
