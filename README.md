# Mobile Doctor — Shop Management System (Ubuntu VPS Edition)

**Mobile Doctor** (Kadamchal Bazar, Sylhet) — দোকানের রিপেয়ার জব, ৪-স্তরের ওয়ারেন্টি ভেরিফিকেশন, ক্যাশবুক (আয়-ব্যয়), বাকি পাওনা, ফটো প্রুফ এবং খাতভিত্তিক বাজেট ও মাইক্রোস্কোপ ফান্ড ম্যানেজমেন্ট ওয়েব অ্যাপ্লিকেশন।

## মূল ফিচারসমূহ
- **সম্পূর্ণ সেলফ-হোস্টেড (Ubuntu VPS, Docker ছাড়া):** কোনো ক্লাউড কোটা বা Firebase লিমিট নেই। সব ডেটা VPS-এর `./data/mobile-doctor-db.json` ফাইলে অ্যাটমিকভাবে সেভ হয় এবং প্রতিদিন অটোমেটিক ব্যাকআপ (`./data/backups/`) তৈরি হয়।
- **একক মালিকের পাসওয়ার্ড লক:** `.env.local`-এর `OWNER_PASSWORD` এবং `HttpOnly` সাইনড কুকি সেশন দিয়ে সুরক্ষিত।
- **৪-স্তরের ওয়ারেন্টি যাচাই (IMEI ছাড়াও কাজ করবে):** `seal_code` (ডিফল্ট জব ID), কাস্টমারের ফোনের শেষ ৪ ডিজিট + মডেল সার্চ, ডেলিভারি তারিখ-লকড ওয়ারেন্টি কাউন্টডাউন, এবং VPS-এ ড্যামেজ প্রুফ ছবি আপলোড + WhatsApp / 58mm-80mm প্রিন্ট রিসিপ্ট।
- **ক্যাশবুক ও মাইক্রোস্কোপ ফান্ড:** মোট আয় থেকে পার্টস, মাইক্রোস্কোপ/টুলস ফান্ড, দোকান ভাড়া, ব্যক্তিগত খরচ ও জরুরি ফান্ডের শতকরা ভাগ ও নিরাপদ খরচ লিমিট।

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

ভবিষ্যতে GitHub-এ কোনো পরিবর্তন করলে নতুন করে `git clone` করবেন না। শুধু নিচের ৪টি কমান্ড চালালেই কোড আপডেট হয়ে যাবে:

```bash
cd /opt/mobile-doctor-shop
git pull origin main
npm install && npm run build
sudo systemctl restart mobile-doctor
```

> **ডাটা নিরাপত্তা নোট:** `.gitignore`-এ `/data/` এবং `.env.local` বাদ দেওয়া আছে। তাই `git pull` করলে আপনার দোকানের ডেটাবেজ (`./data/mobile-doctor-db.json`), ডেইলি ব্যাকআপ (`./data/backups/`), আপলোড করা ছবি (`./data/uploads/`), বা পাসওয়ার্ড কখনোই মুছবে না।
