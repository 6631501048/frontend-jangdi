# JangDi Frontend

เว็บแอปสำหรับจ้างงานและเสนอบริการขนาดเล็กในชุมชนนักศึกษามหาวิทยาลัยแม่ฟ้าหลวง พัฒนาด้วย Vue 3 และ Vite รองรับภาษาไทยและการใช้งานบนมือถือ

Repository นี้เป็น **frontend** ส่วน API อยู่ใน repository `backend` แยกต่างหาก หากใช้สคริปต์แชร์ลิงก์หรือทดสอบร่วมกับ backend ให้วางโฟลเดอร์ไว้คู่กัน:

```text
jangdi/
├── frontend/    # repository นี้
└── backend/     # Express API และ MongoDB
```

## ฟังก์ชันหลัก

| บทบาท | การใช้งาน |
| --- | --- |
| Hirer — ผู้ว่าจ้าง | ประกาศงาน เลือกผู้สมัคร ขอใช้บริการ ชำระเงินทดสอบ ตรวจหลักฐาน ปิดงาน และขอคืนเงิน |
| Worker — ผู้รับจ้าง | ค้นหาและสมัครงาน ประกาศบริการ ตอบรับคำขอ ส่งหลักฐาน และติดตามค่าจ้าง |
| Admin — ผู้ดูแล | ตรวจประกาศ จัดการผู้ใช้ การเงินและคืนเงิน รายงาน SOS และความคิดเห็นผู้ทดสอบ |

สมาชิกสลับ Hirer/Worker ได้ในบัญชีเดียว มีโปรไฟล์ รูปประจำตัว รีวิว แจ้งเตือน และคู่มือเริ่มใช้งานที่เปิดซ้ำได้จากเมนูเหนือปุ่มออกจากระบบ

## เทคโนโลยี

- Vue 3, Vue Router, Pinia
- Vite, Axios, Socket.IO client
- Google Identity Services และ Stripe test checkout ผ่าน backend
- CSS design system และคอมโพเนนต์ร่วมใน `src/components/`

## เริ่มใช้งานในเครื่อง

ใช้ Node.js 22.x และ npm โดยโครงการนี้ตรวจด้วย Node.js 22.14.0 มี `package-lock.json` สำหรับติดตั้ง dependencies ให้ตรงกัน

รันจาก root ของ repository นี้:

```powershell
npm ci
Copy-Item .env.example .env
```

คำสั่งคัดลอก `.env` ใช้เมื่อตั้งค่าเครื่องครั้งแรกเท่านั้น หากมีไฟล์อยู่แล้วให้แก้ค่าปัจจุบัน ไม่เขียนทับค่าเดิม

ตั้งค่า `.env` สำหรับ local development:

```dotenv
VITE_API_BASE_URL=http://localhost:4000/api
VITE_SOCKET_URL=http://localhost:4000
VITE_GOOGLE_CLIENT_ID=your_google_web_client_id
```

`VITE_GOOGLE_CLIENT_ID` ต้องตรงกับ client ที่ backend ใช้ตรวจ Google ID token ตัวแปรที่ขึ้นต้นด้วย `VITE_` จะอยู่ใน JavaScript ที่ส่งให้ browser จึงใช้สำหรับ public configuration เท่านั้น

เปิด backend ที่พอร์ต `4000` ตาม README ของ backend แล้วเปิด frontend:

```powershell
npm run dev
```

เข้า `http://localhost:5173` หากเปลี่ยน frontend origin ให้ตั้ง `CLIENT_URL` ของ backend และ Google client configuration ให้สอดคล้องกัน

Vite มี proxy สำหรับ `/api` และ `/uploads` ใน `vite.config.js` หากใช้ API ผ่าน origin เดียวกันสามารถตั้ง `VITE_API_BASE_URL=/api` ได้

`VITE_GOOGLE_MAPS_API_KEY` ในไฟล์ตัวอย่างเป็นค่าจากโครงเดิม ไม่จำเป็นต่อ UI ปัจจุบัน การใช้ตำแหน่งในระบบอาศัย browser geolocation และ backend ไม่ใช่แผนที่ปักหมุดที่ติดตั้งเสร็จแล้ว

## คำสั่งที่ใช้บ่อย

| คำสั่ง | หน้าที่ |
| --- | --- |
| `npm run dev` | เปิด Vite สำหรับพัฒนา |
| `npm test` | ทดสอบด้วย Node test runner และ Vue component loader |
| `npm run build` | สร้าง production bundle ใน `dist/` |
| `npm run preview` | เปิดดู bundle ที่ build แล้วในเครื่อง |

`preview` ใช้ตรวจ bundle ในเครื่อง การเรียก API และ Socket.IO ยังต้องมี backend และการตั้งค่า origin ที่ถูกต้อง

## Flow การใช้งาน

### Hirer

เข้าสู่ระบบ → กรอกโปรไฟล์หากเป็นสมาชิกใหม่ → ประกาศงาน → ผู้ดูแลอนุมัติ → ผู้รับจ้างสมัคร → เลือกผู้รับจ้าง → ชำระเงินทดสอบ → ตรวจหลักฐาน → ยืนยันรับงานและปิดงาน → รีวิว

อีกทางเลือกคือค้นหาบริการที่ Worker ประกาศไว้แล้วส่งคำขอ เมื่อ Worker ตอบรับจะเชื่อมเข้าสู่ flow งานและการชำระเงิน

### Worker

เข้าสู่ระบบ → ค้นหาและสมัครงาน หรือประกาศบริการ → ได้รับเลือก/ตอบรับคำขอ → รอระบบยืนยันการชำระ → เริ่มงาน → ส่งหลักฐาน → รอ Hirer ตรวจรับ → ติดตามการบันทึกจ่ายค่าจ้าง

### Refund

Hirer ที่ชำระแล้วและยังไม่ยืนยันรับงานสามารถส่งเหตุผลและหลักฐานประกอบคำขอได้ งานจะพักระหว่างพิจารณา การอนุมัติคำขอกับการบันทึกคืนเงินสำเร็จเป็นคนละขั้นตอน และมีการแสดงเหตุผลเมื่อคำขอถูกปฏิเสธ

## การเงินและขอบเขตการทดสอบ

- Stripe ใช้ **test mode** และมีทางเลือกสลิปจำลอง ไม่ใช่การชำระ โอน หรือคืนเงินจริง
- การกลับจาก checkout ไม่ได้ยืนยันว่าชำระแล้ว หน้าเว็บต้องอ่านสถานะที่ backend ตรวจสอบ
- งานเสร็จไม่เท่ากับได้รับค่าจ้าง ยอด Worker ที่บันทึกจ่ายแล้วต้องมีข้อมูลการจ่ายและหลักฐานจากผู้ดูแล
- การจำว่าปิด tutorial แล้วใช้ localStorage แยกบัญชี/บทบาทบน browser นี้ ไม่ได้ซิงก์ข้ามอุปกรณ์
- การตรวจอีเมลมหาวิทยาลัยเป็นการตรวจบัญชีอีเมล ไม่ใช่การเชื่อมทะเบียนยืนยันสถานภาพนักศึกษา

## โครงสร้างที่สำคัญ

```text
src/
├── components/    # header, drawer, tutorial, การเงิน, หลักฐาน และ dialog
├── composables/   # navigation, focus และขั้นตอนฟอร์ม
├── router/        # routes และ role guards
├── services/      # API client, รูปแบบข้อมูล และ logic ฝั่ง UI
├── stores/        # auth, notifications, tutorial และสถานะร่วม
├── styles/        # design tokens และรูปแบบร่วม
└── views/
    ├── auth/
    ├── hirer/
    ├── worker/
    └── admin/
tests/             # unit และ component tests
scripts/           # browser checks และเครื่องมือแชร์ลิงก์
docs/              # บันทึกฟีเจอร์และผลตรวจ UI
```

## ตรวจ UI ด้วย Chrome และข้อมูลจำลอง

ติดตั้ง Google Chrome หรือกำหนด `CHROME_PATH` ให้ชี้ executable ที่ต้องการ จากนั้นเปิด Vite บนพอร์ตแยกสำหรับทดสอบ:

```powershell
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5186 --strictPort
```

อีก terminal หนึ่ง:

```powershell
$env:HIRER_PREVIEW_URL='http://127.0.0.1:5186'
node scripts/check-tutorial-ui.cjs
node scripts/check-payment-ui.cjs
```

สองสคริปต์นี้ใช้บัญชีและ API fixtures แยกจากข้อมูลจริง บันทึกภาพและผลตรวจใน `docs/ui-review/` ส่วนสคริปต์ migration/repair หรือ live checks อื่นต้องอ่านเงื่อนไขก่อนใช้ ไม่ใช่ทุกสคริปต์ใน `scripts/` ที่เป็นการทดสอบแบบไม่เขียนข้อมูล

## แชร์ลิงก์ชั่วคราว

สคริปต์ปัจจุบันใช้ Windows PowerShell, backend ที่อยู่ใน `../backend` และ `cloudflared` หากติดตั้ง cloudflared คนละตำแหน่ง ให้กำหนด `CLOUDFLARED_PATH`

```powershell
powershell -File scripts/start-share.ps1
```

ตรวจ URL และสถานะหลังเริ่มทำงาน:

```powershell
Get-Content .password-recovery/share/session.json -Raw | ConvertFrom-Json | Select-Object status,url
```

หยุด session ที่สคริปต์สร้าง:

```powershell
powershell -File scripts/stop-share.ps1
```

เครื่องต้องเปิดอยู่ตลอดการใช้งาน และ URL อาจเปลี่ยนเมื่อเริ่ม tunnel ใหม่ ต้องตั้ง Google client ให้รองรับ frontend origin ของลิงก์ที่ใช้อยู่ สคริปต์ใช้พอร์ต local `5180`, `5181` และ backend ทดสอบ `4001`

ชุดแชร์ build แยกไว้ใน `.password-recovery/share/dist` จึงไม่ใช่ `dist/` ที่ได้จาก `npm run build` ปกติ การอัปเดตหน้าบนลิงก์เดิมต้อง build ลง directory ของชุดแชร์ด้วยค่า API แบบ same-origin ไม่ใช่เพียง commit โค้ด

## หมายเหตุสำหรับนำขึ้น Git

เก็บ `.env.example` และ lockfile ไว้ใน Git ส่วน `.env`, credentials, `node_modules/`, build output และสถานะการแชร์ชั่วคราวเป็นข้อมูลเฉพาะเครื่อง ไม่ใส่ secret, reset token หรือข้อมูลบัญชีจริงใน README และภาพประกอบ

การเพิ่มคอมเมนต์ควรอธิบายเหตุผล ข้อจำกัด หรือเงื่อนไขที่อ่านจากโค้ดอย่างเดียวไม่ชัด คงคำอธิบายเรื่องสิทธิ์ การชำระเงิน transaction และการป้องกัน race condition ไว้

รายละเอียดฟีเจอร์ล่าสุด: [Tutorial](docs/tutorial-guide-th.txt), [Payment UI](docs/payment-ui-review-th.txt)
