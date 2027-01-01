# لعبة طفشان (Tafshan) — حزمة النشر الفوري برابط عام

تم تصميم اللعبة بدون أي قواعد بيانات وبدون تسجيل أو جمع أي بيانات شخصية، مع **تشفير طرف لطرف (ECDH P-256 + AES-256-GCM)** داخل متصفح المستخدم، وقفل صارم لكل غرفة على شخصين فقط لمنع أي تداخل بين المحادثات بنسبة 100%.

---

## الطريقة الأولى (الأسرع والأفضل - رابط مجاني فوري على Cloudflare Workers)

1. افتح الطرفية (Terminal) داخل مجلد `cloudflare-worker`:
   ```bash
   cd cloudflare-worker
   npx wrangler deploy
   ```
2. خلال ثوانٍ سيظهر لك رابطك العام المباشر الجاهز للنشر:
   `https://tafshan.<your-subdomain>.workers.dev`
   ويمكنك ربطه بأي نطاق خاص بك من لوحة تحكم Cloudflare بضغطة واحدة.

---

## الطريقة الثانية (نشر مجاني عبر Render.com أو Railway باستخدام Node.js)

1. ارفع محتويات هذا المجلد إلى مستودع GitHub خاص بك.
2. ادخل إلى `https://dashboard.render.com/blueprint/new` واختر المستودع (سيقرأ ملف `render.yaml` تلقائياً).
3. اضغط **Apply** لتحصل فوراً على رابط عام مثل:
   `https://tafshan.onrender.com`
