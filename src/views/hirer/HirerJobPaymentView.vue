<script setup>
import { usePageNavigation } from "../../composables/usePageNavigation";
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { useRoute } from 'vue-router';
import api from '../../services/api';
import AppHeader from '../../components/AppHeader.vue';
import PaymentSlipForm from '../../components/PaymentSlipForm.vue';
import PaymentSlipImage from '../../components/PaymentSlipImage.vue';
import { money,dateTime } from '../../services/finance';
import { paymentPresentation } from '../../services/paymentPresentation';
const { goBack } = usePageNavigation();
const route=useRoute();
// This page is keyed by route.path; keep in-flight requests bound to its original resource.
const pageId = route.params.id;
const job=ref(null),payment=ref(null),config=ref(null),stripeStatus=ref(null),loading=ref(false),busy=ref(false),error=ref(''),success=ref('');
const canSubmit=computed(()=>payment.value && ['pending','slip_rejected'].includes(payment.value.status) && ['demo','slip_demo'].includes(payment.value.paymentMode));
const isStripe=computed(()=>payment.value?.paymentMode==='stripe_test');
const presentation=computed(()=>paymentPresentation(payment.value?.status,'hirer',!!payment.value?.hasPayoutSlip));
const steps=computed(()=>[
  {title:'ชำระเงิน',description:'บัตรหรือ PromptPay ผ่าน Stripe ไม่ต้องแนบสลิป',done:['held','payout_pending','released','disputed','refund_pending','refunded'].includes(payment.value?.status)},
  {title:'เริ่มงานและส่งงาน',description:'ผู้รับจ้างทำงานและส่งหลักฐาน',done:['awaiting_confirmation','completed'].includes(job.value?.status)},
  {title:'ตรวจรับงาน',description:'ตรวจผลงานก่อนยืนยันรับงาน',done:job.value?.status==='completed'},
  {title:'ติดตามการจ่ายค่าจ้าง',description:'admin จ่ายค่าจ้างและแนบสลิปให้ worker',done:!!payment.value?.hasPayoutSlip},
]);
const nextAction=computed(()=>({pending:isStripe.value?'ชำระผ่าน Stripe แล้วระบบจะตรวจสถานะให้อัตโนมัติ':'ชำระผ่าน Stripe ด้านล่างได้โดยไม่ต้องแนบสลิป หรือเลือกทดสอบด้วยสลิปจำลอง',slip_rejected:'ตรวจเหตุผลที่ถูกปฏิเสธ แล้วแนบสลิปใหม่',awaiting_verification:'รอผู้ดูแลตรวจสลิป เมื่ออนุมัติแล้วผู้รับจ้างจะเริ่มงานได้',held:'ชำระแล้ว ผู้รับจ้างเริ่มงานได้ ติดตามงานและตรวจรับที่หน้ารายละเอียดงาน',payout_pending:'ตรวจรับงานแล้ว รอผู้ดูแลบันทึกจ่ายค่าจ้าง',released:'ตรวจรับงานแล้ว ดูรายละเอียดและหลักฐานการจ่ายด้านล่าง',disputed:'รอผลพิจารณาคืนเงิน ติดตามสถานะได้ที่หน้านี้',refund_pending:'รอผู้ดูแลบันทึกคืนเงินพร้อมสลิป',refunded:'คืนเงินแล้ว ตรวจสอบรายละเอียดรายการได้ด้านล่าง'})[payment.value?.status] || 'ตรวจสอบรายละเอียดรายการด้านล่าง');
let refreshTimer,disposed=false,inFlight=false;
const needsSync=()=>isStripe.value && ((payment.value.status==='pending' && payment.value.hasStripeSession) || (payment.value.status==='disputed' && payment.value.refundDecision==='approved' && payment.value.stripeRefundId && !['failed','canceled'].includes(payment.value.refundStatus)));
const shouldRefresh=()=>needsSync() || ['held','payout_pending','refund_pending'].includes(payment.value?.status) || (payment.value?.status==='refunded' && !payment.value.hasRefundSlip);
async function load(quiet=false){
  if(inFlight || disposed)return;
  inFlight=true;clearTimeout(refreshTimer);
  if(!quiet)loading.value=true;error.value='';
  try{
    const [j,p,c,s]=await Promise.all([api.get(`/jobs/${pageId}`),api.get(`/payments/${pageId}/mock`),api.get('/payments/config'),api.get('/payments/stripe/status').catch(()=>({data:{ready:false}}))]);
    if(disposed)return;
    job.value=j.data;payment.value=p.data;config.value=c.data;stripeStatus.value=s.data;
    if(needsSync()){
      await api.post(`/payments/${pageId}/stripe/sync`);
      const updated=await api.get(`/payments/${pageId}/mock`);
      if(!disposed)payment.value=updated.data;
    }
  }
  catch(err){error.value=err.response?.data?.message || 'โหลดรายละเอียดการชำระเงินไม่สำเร็จ';}
  finally{loading.value=false;inFlight=false;if(!disposed && shouldRefresh())refreshTimer=setTimeout(()=>load(true),8000);}
}
async function saved(message){success.value=message;await load();}
async function checkout(){
  if(busy.value || !stripeStatus.value?.ready)return;
  busy.value=true;error.value='';
  try{const {data}=await api.post(`/payments/${pageId}/checkout`);if(disposed)return;const url=new URL(data.url);if(url.protocol!=='https:' || url.hostname!=='checkout.stripe.com')throw new Error('Invalid URL');window.location.assign(url.href);}
  catch(err){error.value=err.response?.data?.message || 'เปิด Stripe ทดสอบไม่สำเร็จ';}
  finally{busy.value=false;}
}
onMounted(()=>load());
onBeforeUnmount(()=>{disposed=true;clearTimeout(refreshTimer);});
</script>
<template>
  <main class="payment jd-page"><AppHeader title="ชำระเงินและติดตามสถานะ" :back-to="`/hirer/my-jobs/${pageId}`" /><div class="content">
    <nav class="payment-navigation" aria-label="ไปหน้าที่เกี่ยวข้องกับการชำระเงิน"><button type="button" class="secondary" @click="goBack(`/hirer/my-jobs/${pageId}`, true)">รายละเอียดงาน</button><RouterLink class="secondary" replace :to="{name:'hirer-my-jobs'}">งานของฉัน</RouterLink><RouterLink class="secondary" replace to="/hirer">หน้าแรก</RouterLink></nav>
    <p class="notice">โหมดทดสอบ ไม่มีการตัดเงินหรือโอนเงินจริง</p>
    <p v-if="error" class="error" role="alert">{{error}}</p><p v-if="success" class="success" role="status">{{success}}</p>
    <p v-if="loading" class="loading-state" role="status">กำลังโหลดข้อมูลการชำระเงิน…</p>
    <template v-else-if="job && payment && config">
      <section class="card payment-hero"><p class="eyebrow">การชำระเงินสำหรับงานนี้</p><h2>{{job.title}}</h2><span class="payment-state" :class="presentation.tone">{{presentation.label}}</span><p class="hero-amount-label">ยอดชำระรวมค่าบริการ</p><p class="hero-amount">฿ {{money(payment.totalDue)}}</p><div class="next-action" role="status"><strong>ขั้นตอนถัดไป</strong><p>{{nextAction}}</p></div><p v-if="shouldRefresh()" class="hint">ตรวจสอบสถานะอัตโนมัติทุก 8 วินาทีขณะเปิดหน้านี้</p><RouterLink v-if="payment.status !== 'pending'" class="primary job-action" :to="{name:'hirer-job-detail',params:{id:pageId}}">{{payment.status === 'held' ? 'ติดตามงาน / ตรวจรับงาน' : 'ดูรายละเอียดงานและผลดำเนินการ'}}</RouterLink></section>
      <section v-if="payment.status==='pending'" class="card checkout-card"><p class="eyebrow">เลือกวิธีชำระเงิน</p><h2>ชำระด้วยบัตร / PromptPay ผ่าน Stripe ทดสอบ</h2><p class="hint">ชำระผ่านบัตรหรือ QR ได้โดยไม่ต้องแนบสลิป</p><p v-if="!stripeStatus?.ready" class="notice">Stripe ทดสอบยังไม่พร้อม กรุณาติดต่อผู้ดูแล หรือลองตรวจสอบสถานะใหม่ภายหลัง</p><button class="primary checkout-button" :disabled="busy || !stripeStatus?.ready" @click="checkout">{{busy?'กำลังเปิด Stripe…':'ชำระผ่าน Stripe ทดสอบ (บัตร / PromptPay)'}}</button><details class="checkout-help"><summary>วิธีทดสอบบัตรและ PromptPay</summary><p class="hint">เลือกบัตรหรือ PromptPay บนหน้า Stripe โดย PromptPay จะแสดง QR สำหรับทดสอบ หากยกเลิกหรือบัตรถูกปฏิเสธ สามารถเปิด Stripe เพื่อลองใหม่ได้</p><p class="notice">ใช้โหมดทดสอบเท่านั้น ไม่ต้องโอนเงินจริงผ่านแอปธนาคาร สร้าง QR แล้วยังไม่ถือว่าชำระ ต้องรอ Stripe ยืนยันก่อนเริ่มงาน</p></details></section>
      <p v-if="route.query.checkout==='success' && payment.status==='pending'" class="notice" role="status">กลับจาก Stripe แล้ว กำลังตรวจสอบการชำระเงินกับ Stripe อัตโนมัติ การกลับมาหน้านี้ยังไม่ถือว่าชำระสำเร็จ</p>
      <p v-if="route.query.checkout==='cancelled' && payment.status==='pending'" class="notice" role="status">คุณกลับจากหน้าชำระเงินโดยยังไม่มีการยืนยันสำเร็จ สามารถเปิด Stripe เพื่อลองใหม่ได้</p>
      <section class="card order-breakdown"><h2>รายละเอียดค่าใช้จ่าย</h2><dl><div><dt>ค่าจ้างผู้รับจ้าง</dt><dd>฿ {{money(payment.amount)}}</dd></div><div><dt>ค่าบริการแพลตฟอร์มรวมค่าธรรมเนียมธุรกรรม</dt><dd>฿ {{money(payment.platformFeeAmount)}}</dd></div><div class="total"><dt>{{payment.paymentMode==='stripe_test'?'ยอดชำระผ่าน Stripe ทดสอบ':'ยอดชำระทดสอบ'}}</dt><dd>฿ {{money(payment.totalDue)}}</dd></div></dl><p class="hint">ยอดรวมแสดงจากรายการของงานนี้ ค่าบริการด้านบนรวมในยอดชำระแล้ว</p></section>
      <section v-if="payment.status==='awaiting_verification'" class="card"><h2>รอผู้ดูแลตรวจรับสลิป</h2><p>ส่งหลักฐานแล้ว ผู้รับจ้างจะเริ่มงานได้หลังผู้ดูแลอนุมัติ กดตรวจสอบสถานะเพื่อดูผลล่าสุด</p></section>
      <p v-if="payment.slipReviewNotes" class="notice">ผลตรวจสลิป: {{payment.slipReviewNotes}}</p>
      <section v-if="payment.status==='payout_pending'" class="card"><h2>รับงานแล้ว รอผู้ดูแลจ่ายค่าจ้าง</h2><p>ยืนยันงานเสร็จแล้ว แต่ยังไม่มีการบันทึกสลิปจ่ายให้ผู้รับจ้าง</p></section>
      <section v-if="payment.status==='refund_pending'" class="card"><h2>อนุมัติคืนเงินแล้ว รอสลิปคืนเงิน</h2><p>ผู้ดูแลจะบันทึกคืนเงินจำลองเต็มยอด ฿ {{money(payment.refundAmount)}}</p></section>
      <section v-if="payment.status==='refunded' && !payment.hasRefundSlip" class="card"><h2>คืนเงินแล้ว รอผู้ดูแลแนบหลักฐาน</h2><p>{{payment.refundMethod==='stripe'?'Stripe ยืนยันคืนเงินแล้ว ไม่ต้องโอนคืนซ้ำ':'รายการเดิมบันทึกคืนเงินแล้ว'}} ผู้ดูแลจะนำหลักฐานมาแนบในรายการนี้</p></section>
      <section v-if="payment.paymentMode==='stripe_test' && payment.status==='disputed' && payment.refundDecision==='approved' && payment.refundMethod==='stripe'" class="card"><h2>สถานะคืนเงินผ่าน Stripe ทดสอบ</h2><p v-if="['failed','canceled'].includes(payment.refundStatus)" class="error">Stripe คืนเงินไม่สำเร็จ กรุณาติดต่อผู้ดูแลเพื่อตรวจสอบ</p><p v-else>อนุมัติคำขอแล้ว กำลังรอ Stripe ยืนยันการคืนเงิน ยังไม่บันทึกว่าคืนเงินสำเร็จ</p></section>
      <section v-if="payment.hasInboundSlip || payment.hasPayoutSlip || payment.hasRefundSlip" class="card evidence-card"><h2>หลักฐานของรายการนี้</h2><div v-if="payment.hasInboundSlip"><h3>สลิปที่ส่งให้ผู้ดูแล</h3><PaymentSlipImage :payment-id="payment.id" direction="inbound" :version="payment.inboundSlipVersion" /></div><div v-if="payment.hasPayoutSlip"><h3>หลักฐานที่ผู้ดูแลจ่ายค่าจ้างให้ผู้รับจ้าง</h3><p>บันทึกจ่าย ฿ {{money(payment.payoutAmount ?? payment.netAmountToWorker)}} เมื่อ {{dateTime(payment.paidAt)}} · เลขอ้างอิง {{payment.payoutReference}}</p><PaymentSlipImage :payment-id="payment.id" direction="payout" /></div><div v-if="payment.hasRefundSlip"><h3>หลักฐานคืนเงินที่ผู้ดูแลแนบ</h3><p>เลขอ้างอิง {{payment.refundReference}}</p><PaymentSlipImage :payment-id="payment.id" direction="refund" /></div></section>
      <details v-if="canSubmit" class="card"><summary>ทางเลือก: ทดสอบรับเงินด้วยสลิปจำลอง</summary><h2>1. ตรวจสอบบัญชีทดสอบ</h2><p>{{config.bank?.name}}</p><p>เลขบัญชี: <strong>{{config.bank?.accountNumber}}</strong></p><p>ชื่อบัญชี: {{config.bank?.accountName}}</p><p class="hint">เป็นข้อมูลตัวอย่างสำหรับจำลอง ไม่ใช่บัญชีรับเงินจริง</p><h2>2. แนบสลิปทดสอบ</h2><p class="hint">ตรวจยอด ฿ {{money(payment.totalDue)}} แล้วเลือกภาพสลิปตัวอย่าง ผู้ดูแลจะเป็นผู้ยืนยันรับเงิน</p><PaymentSlipForm :endpoint="`/payments/${pageId}/slips/inbound`" label="ยืนยันโอนจำลองและส่งสลิป" @saved="saved" /></details>
      <details class="card process-card"><summary>ขั้นตอนการชำระเงิน</summary><ol class="steps"><li v-for="(step,index) in steps" :key="step.title" :class="{done:step.done}"><span class="step-number">{{step.done?'✓':index+1}}</span><div><strong>{{step.title}}</strong><p class="hint">{{step.description}}</p></div></li></ol></details>
      <details v-if="isStripe || payment.status==='pending'" class="card"><summary>รายละเอียดค่าธรรมเนียมและการคืนเงินทดสอบ</summary><h2>ค่าธรรมเนียมธุรกรรมจำลอง</h2><p>{{payment.mockGatewayFeePercent ?? config.mockStripeFeePercent ?? 3.65}}% ของยอดชำระรวม + ฿{{money(payment.mockGatewayFeeFixedAmount ?? config.mockStripeFixedFeeAmount ?? 10)}} = ฿ {{money(payment.mockGatewayFeeAmount ?? payment.gatewayFeeAmount ?? (Number(payment.totalDue) * Number(payment.mockGatewayFeePercent ?? config.mockStripeFeePercent ?? 3.65) / 100 + Number(payment.mockGatewayFeeFixedAmount ?? config.mockStripeFixedFeeAmount ?? 10)))}}</p><p class="hint">รวมอยู่ในค่าบริการแพลตฟอร์มแล้ว และหักเป็นต้นทุนจากรายได้แอป ไม่หักจากค่าจ้างผู้รับจ้าง</p><p class="hint">ชำระผ่าน Stripe แล้วไม่ต้องแนบสลิป ระบบตรวจผลจาก Stripe โดยตรง ส่วนคำขอคืนเงินใหม่ให้ผู้ดูแลพิจารณาและบันทึกหลักฐานคืนเงินในระบบ</p></details>
    </template>
    <div class="page-actions"><button class="secondary" :disabled="loading || busy" @click="load()">ตรวจสอบสถานะล่าสุด</button><button type="button" class="secondary" @click="goBack(`/hirer/my-jobs/${pageId}`, true)">กลับรายละเอียดงาน</button></div>
  </div></main>
</template>

<style scoped>
.payment{min-height:100vh;background:var(--jd-canvas);color:var(--jd-ink)}.content{max-width:960px;margin:auto;padding:24px;display:grid;gap:18px;font-size:.875rem;line-height:1.8}.card{background:white;padding:24px;border-radius:18px;border:1px solid var(--jd-line)}h2{font-size:1.125rem;margin:0 0 14px;line-height:1.7}h3{font-size:1rem;margin:20px 0 10px}.eyebrow{margin:0 0 8px;color:var(--jd-brand);font-size:.8125rem;font-weight:700}.payment-navigation{display:flex;flex-wrap:wrap;gap:8px}.payment-navigation :is(a,button){min-height:44px;padding:10px 16px}.payment-hero{background:var(--jd-peach-soft);border-color:#e8b7a7}.payment-hero h2{font-size:1.5rem;margin:0 0 12px;overflow-wrap:anywhere}.payment-state{display:inline-block;font-weight:600;font-size:.8125rem;padding:5px 10px;border-radius:8px;background:white;color:var(--jd-ink)}.payment-state.success{background:var(--jd-success-soft);color:var(--jd-success)}.payment-state.warning{background:var(--jd-warning-soft);color:var(--jd-warning)}.payment-state.info{background:var(--jd-info-soft);color:var(--jd-info)}.payment-state.danger{background:var(--jd-danger-soft);color:var(--jd-danger)}.hero-amount-label{margin:20px 0 0;font-size:.875rem}.hero-amount{font-size:clamp(2rem,5vw,2.75rem);font-weight:800;line-height:1.4;margin:4px 0 20px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.next-action{padding:14px 16px;background:rgb(255 255 255 / 80%);border-radius:12px}.next-action p{margin:4px 0 0}.job-action{margin-top:16px;max-width:360px}.checkout-card{border-color:var(--jd-brand);border-width:1px}.checkout-button{width:100%;margin-top:18px;min-height:52px!important}.notice{background:var(--jd-accent-soft);color:var(--jd-warning);padding:12px 16px;border-radius:12px;margin:0;font-size:.8125rem}.hint{color:var(--jd-muted);font-size:.8125rem}.error{background:var(--jd-danger-soft);color:var(--jd-danger);padding:14px;border-radius:12px}.success{background:var(--jd-success-soft);color:var(--jd-success);padding:14px;border-radius:12px}dl{margin:0}dl div{display:flex;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:1px solid var(--jd-line)}dt{max-width:65%}dd{margin:0;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}.total{font-size:1.125rem}.total dd{color:var(--jd-brand)}.primary,.secondary{display:flex;align-items:center;justify-content:center;text-align:center;gap:8px;min-height:46px;padding:10px 16px;border-radius:10px;font:inherit;font-size:.875rem;cursor:pointer;text-decoration:none;line-height:1.6}.primary{border:1px solid var(--jd-brand);background:var(--jd-brand);color:white;font-weight:700}.primary:hover{background:var(--jd-brand-hover)}.secondary{border:1px solid var(--jd-input-border);background:white;color:var(--jd-ink)}button:disabled{background:var(--jd-subtle);color:var(--jd-muted);border-color:var(--jd-line);cursor:default}.page-actions{display:flex;flex-wrap:wrap;gap:12px}.page-actions button{flex:1}.steps{list-style:none;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:18px 0 0}.steps li{display:flex;gap:10px;align-items:flex-start}.steps .hint{margin:4px 0}.step-number{display:grid;place-items:center;flex-shrink:0;width:30px;height:30px;background:var(--jd-accent-soft);border-radius:10px;font-weight:700}.done .step-number{background:var(--jd-success-soft);color:var(--jd-success)}summary{min-height:44px;align-content:center;font-weight:600;cursor:pointer}details.card{padding:12px 24px}details[open].card{padding-bottom:24px}details[open] summary{margin-bottom:14px}.evidence-card>div+div{border-top:1px solid var(--jd-line);margin-top:20px}.loading-state{min-height:140px;display:grid;place-items:center;background:white;border:1px solid var(--jd-line);border-radius:16px}@media(max-width:600px){.content{padding:20px 16px}.card{padding:20px}.payment-navigation :is(a,button){flex:1;padding:10px 8px}.steps{grid-template-columns:1fr}.page-actions{flex-direction:column}.total{font-size:1rem}dd{overflow-wrap:anywhere}details.card{padding:12px 20px}.job-action{max-width:none}.payment-hero h2{font-size:1.25rem}}

</style>
