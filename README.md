# Mobile Doctor — Shop Management System

**Mobile Doctor** (Kadamchal Bazar, Sylhet) — দোকানের রিপেয়ার জব, ওয়ারেন্টি ভেরিফিকেশন, ক্যাশবুক (আয়-ব্যয়), বাকি পাওনা এবং খাতভিত্তিক বাজেট ও মাইক্রোস্কোপ ফান্ড ম্যানেজমেন্ট ওয়েব অ্যাপ্লিকেশন।

## মূল ফিচারসমূহ
- **সারসংক্ষেপ (Dashboard):** ৫-কলাম KPI স্ট্রিপ (`মোট নগদ আয়`, `মোট খরচ`, `হাতে নগদ ব্যালেন্স`, `কাস্টমার বাকি`, `হাতে থাকা কাজ`), খাতভিত্তিক ক্যাশফ্লো বার চার্ট, জব স্ট্যাটাস বিশ্লেষণ, নিরাপদ খরচের লিমিট (Safe-to-Spend bars) ও সাম্প্রতিক ৫টি জব।
- **রিপেয়ার খাতা (Retail & B2B):** প্রতিটি মোবাইলের জব ID (`MD-1001`), মডেল, সমস্যা, পার্টস খরচ, বিল, জমা/বাকি ও নিট লাভের অটো হিসাব, ইনলাইন স্ট্যাটাস পরিবর্তন, এবং ১ ক্লিকে `Deliver & Pay Full`।
- **৪-স্তরের ওয়ারেন্টি যাচাই (IMEI না থাকলেও কাজ করবে):**
  1. পার্টসের ভেতরের **Seal / Marker Code** (`seal_code`, ডিফল্ট জব ID — ওয়ারেন্টি জবে বাধ্যতামূলক)
  2. কাস্টমারের **ফোন নম্বরের শেষ ৪ ডিজিট** + মডেল / নাম / IMEI / Job ID স্মার্ট সার্চ
  3. **ডেলিভারি তারিখ-লকড** ওয়ারেন্টি কাউন্টডাউন (`কত দিন আগে ডেলিভারি হয়েছে` এবং `বৈধ / মেয়াদ শেষ`)
  4. **ফিজিক্যাল মার্ক** ও ১ ক্লিকে **WhatsApp / SMS / 58mm-80mm থার্মাল প্রিন্ট রিসিপ্ট**
- **ক্যাশবুক ও নিরাপদ খরচের লিমিট:** আয়/খরচ লেনদেন খাতা (জবের পেমেন্ট ও পার্টস খরচ অটো-সিঙ্কসহ), ১০০% ভ্যালিডেশনযুক্ত বাজেট স্লাইডার, সীমা অতিক্রম সতর্কতা (Overspend Alert) এবং **Microscope & IC Tool Upgrade Fund** ট্র্যাকার।
- **ব্যাকআপ ও এক্সপোর্ট:** ১ ক্লিকে পূর্ণ JSON ব্যাকআপ/রিস্টোর (ভ্যালিডেশনসহ) এবং Excel/Google Sheets UTF-8 BOM CSV এক্সপোর্ট।
- **নিরাপত্তা ও সিঙ্ক:** Google Sign-In (`OWNER_EMAIL` লক), সার্ভার-সাইড টোকেন ভেরিফিকেশন (`/api/auth/verify-owner`), Cloud Firestore সিঙ্ক (`firestore.rules`), এবং Firebase কনফিগ না থাকলে তাৎক্ষণিক **লোকাল প্রিভিউ মোড** (`localStorage`)।

## লোকাল রান ও টেস্ট
```bash
npm install
npm run dev      # লোকাল প্রিভিউ (http://localhost:3000)
npm test         # Vitest ইউনিট টেস্ট
npm run typecheck
npm run lint
npm run build    # প্রোডাকশন বিল্ড যাচাই
```

## Firebase + Google Sign-In (`OWNER_EMAIL`) সেটআপ
1. `.env.example` কপি করে `.env.local` তৈরি করুন:
   ```bash
   cp .env.example .env.local
   ```
2. Firebase Console থেকে Web App config এবং `OWNER_EMAIL` মানগুলো `.env.local`-এ বসান।
3. `firestore.rules` ফাইলে `REPLACE_WITH_OWNER_EMAIL` পরিবর্তন করে আপনার মালিক ইমেইল দিন এবং ডেপ্লয় করুন:
   ```bash
   firebase deploy --only firestore:rules
   ```

## Google Cloud Run ডেপ্লয়মেন্ট
প্রজেক্টে মাল্টি-স্টেজ `Dockerfile` (`output: "standalone"`, `PORT=8080`) প্রস্তুত আছে:
```bash
gcloud run deploy mobile-doctor-shop \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars OWNER_EMAIL=your-email@gmail.com
```
*(ক্লায়েন্ট-সাইড `NEXT_PUBLIC_*` মানগুলো বিল্ড-টাইম `--build-arg` অথবা Cloud Build দিয়ে পাস করুন।)*
