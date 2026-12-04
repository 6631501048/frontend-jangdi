<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import api from '../services/api';
import AppHeader from './AppHeader.vue';
import FinancePeriod from './FinancePeriod.vue';
import PaymentSlipImage from './PaymentSlipImage.vue';
import { money, dateTime } from '../services/finance';
import { paymentModeLabel, paymentPresentation, visiblePaymentEvidence } from '../services/paymentPresentation';

const props = defineProps({ role: { type: String, required: true }, transactionsOnly: { type: Boolean, default: false } });
const route = useRoute();
const isHirer = computed(() => props.role === 'hirer');
const readFilters = () => ({ period: route.query.period || 'month', start: route.query.start || '', end: route.query.end || '' });
const filters = ref(readFilters()), appliedFilters = ref({ ...filters.value });
const summary = ref(null), loading = ref(false), error = ref(''), showBalance = ref(true);
const expandedSlip = ref(null), search = ref(''), page = ref(1);
const pageSize = 8;
let requestId = 0;
const home = computed(() => isHirer.value ? '/hirer' : '/worker/feed');
const jobsPath = computed(() => isHirer.value ? '/hirer/my-jobs' : '/worker/jobs');
const lifetime = computed(() => summary.value?.lifetime || {});
const value = key => Number(lifetime.value[key] || 0);
const amount = value => showBalance.value ? `฿ ${money(value)}` : '••••••';
const paymentInfo = tx => paymentPresentation(tx.status, props.role, !!tx.hasPayoutSlip);
const evidenceFor = tx => visiblePaymentEvidence(tx, props.role);
const transactions = computed(() => [...(summary.value?.transactions || [])].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)));
const filtered = computed(() => {
  const term = search.value.trim().toLocaleLowerCase('th-TH');
  return transactions.value.filter(tx => !term || `${tx.jobTitle} ${paymentInfo(tx).label}`.toLocaleLowerCase('th-TH').includes(term));
});
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
const rows = computed(() => props.transactionsOnly ? filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize) : transactions.value.slice(0, 4));
const statusCards = computed(() => isHirer.value ? [
  { label: 'รอคุณชำระ / ส่งสลิปใหม่', amount: value('pending') + value('slip_rejected'), hint: 'เปิดงานของคุณเพื่อดำเนินการ', tone: 'warning' },
  { label: 'ชำระแล้ว · งานกำลังดำเนินการ', amount: value('held'), hint: 'รอผู้รับจ้างส่งงานและคุณตรวจรับ', tone: 'info' },
  { label: 'งานเสร็จ · รอจ่ายค่าจ้าง', amount: value('payout_pending'), hint: 'รอผู้ดูแลบันทึกจ่ายให้ผู้รับจ้าง', tone: 'neutral' },
  { label: 'อยู่ระหว่างขอคืนเงิน', amount: value('disputed') + value('refund_pending'), hint: 'รวมรอพิจารณาและอนุมัติรอคืน', tone: 'warning' },
] : [
  { label: 'รอชำระ / ตรวจสลิป', amount: value('pending') + value('slip_rejected') + value('awaiting_verification'), hint: 'รอผู้ว่าจ้างชำระและยืนยันรายการ', tone: 'neutral' },
  { label: 'ชำระแล้ว · รอส่งมอบงาน', amount: value('held'), hint: 'ยังไม่นับเป็นค่าจ้างที่บันทึกจ่ายแล้ว', tone: 'info' },
  { label: 'งานเสร็จ · รอผู้ดูแลจ่าย', amount: value('payout_pending'), hint: 'ผู้ว่าจ้างตรวจรับแล้ว รอหลักฐานจ่าย', tone: 'warning' },
  { label: 'พักระหว่างขอคืนเงิน', amount: value('disputed') + value('refund_pending'), hint: 'ยังไม่ใช่รายรับของคุณ', tone: 'warning' },
]);
const breakdown = computed(() => [
  ['pending', isHirer.value ? 'รอคุณชำระเงิน' : 'รอผู้ว่าจ้างชำระเงิน'], ['awaiting_verification', 'รอผู้ดูแลตรวจสลิป'],
  ['slip_rejected', isHirer.value ? 'สลิปถูกปฏิเสธ รอส่งใหม่' : 'รอผู้ว่าจ้างส่งสลิปใหม่'], ['held', 'ชำระแล้ว รอส่งมอบ / ตรวจรับงาน'],
  ['payout_pending', 'งานเสร็จ รอผู้ดูแลจ่ายค่าจ้าง'], ['disputed', 'รอพิจารณาคืนเงิน'], ['refund_pending', 'อนุมัติแล้ว รอคืนเงิน'],
  ['refunded', isHirer.value ? 'คืนเงินให้คุณแล้ว' : 'คืนให้ผู้ว่าจ้าง ไม่ใช่รายรับของคุณ'],
]);
const nextAction = computed(() => {
  if (isHirer.value && value('pending') + value('slip_rejected') > 0) return { title: 'มีรายการรอคุณดำเนินการ', text: 'เปิดงานของฉัน เพื่อชำระเงินหรือตรวจเหตุผลและส่งสลิปใหม่', label: 'ไปที่งานของฉัน' };
  if (!isHirer.value && value('payout_pending') > 0) return { title: 'งานตรวจรับแล้ว กำลังรอจ่ายค่าจ้าง', text: 'ยอดนี้จะแสดงในยอดรับสะสม เมื่อผู้ดูแลบันทึกจ่ายและแนบหลักฐานแล้ว', label: 'ติดตามงานและค่าจ้าง' };
  return { title: isHirer.value ? 'ติดตามเงินไปพร้อมกับงาน' : 'งานเสร็จ กับได้รับค่าจ้าง เป็นคนละขั้นตอน', text: isHirer.value ? 'ดูความคืบหน้า ตรวจหลักฐาน และยืนยันรับงานจากงานของฉัน' : 'ส่งหลักฐาน → ผู้ว่าจ้างตรวจรับ → ผู้ดูแลบันทึกจ่ายค่าจ้าง', label: isHirer.value ? 'เปิดงานของฉัน' : 'เปิดงานและบริการของฉัน' };
});
async function load() {
  const id = ++requestId, requested = { ...filters.value };
  loading.value = true; error.value = ''; expandedSlip.value = null;
  try {
    const { data } = await api.get('/payments/overview', { params: requested });
    if (id === requestId) { summary.value = data; appliedFilters.value = requested; page.value = 1; }
  } catch (err) { if (id === requestId) { summary.value = null; error.value = err.response?.data?.message || 'โหลดข้อมูลการเงินไม่สำเร็จ กรุณาลองใหม่'; } }
  finally { if (id === requestId) loading.value = false; }
}
function toggleAmounts() { showBalance.value = !showBalance.value; expandedSlip.value = null; }
watch(search, () => { page.value = 1; expandedSlip.value = null; });
watch(() => [route.query.period, route.query.start, route.query.end], () => { filters.value = readFilters(); load(); });
onMounted(load);
onBeforeUnmount(() => { requestId++; });
const allTransactionsRoute = computed(() => ({ name: isHirer.value ? 'hirer-payment-transactions' : 'worker-payment-transactions', query: { ...appliedFilters.value } }));
</script>

<template>
  <main class="payment-page jd-page">
    <AppHeader :title="transactionsOnly ? (isHirer ? 'ประวัติการชำระเงิน' : 'ประวัติค่าจ้างที่จ่ายแล้ว') : (isHirer ? 'การชำระเงินของฉัน' : 'รายรับและค่าจ้างของฉัน')" :back-to="transactionsOnly ? (isHirer ? '/hirer/payment' : '/worker/payment') : home" />
    <div class="finance-content">
      <header class="finance-heading"><div><p class="eyebrow">การเงิน · {{ isHirer ? 'ผู้ว่าจ้าง' : 'ผู้รับจ้าง' }}</p><h2>{{ transactionsOnly ? 'ค้นหารายการและเปิดดูหลักฐาน' : isHirer ? 'รู้ยอดชำระ ติดตามงานได้ชัดเจน' : 'เห็นค่าจ้างชัด รู้ว่ารอขั้นตอนไหน' }}</h2><p class="muted">{{ isHirer ? 'ยอดชำระ สถานะงาน และหลักฐาน อยู่ในที่เดียว' : 'แยกค่าจ้างที่จ่ายแล้ว ออกจากยอดที่ยังรอดำเนินการ' }}</p></div><button type="button" class="amount-toggle" :aria-pressed="!showBalance" @click="toggleAmounts">{{ showBalance ? 'ซ่อนยอดเงิน' : 'แสดงยอดเงิน' }}</button></header>
      <p class="test-notice"><span>โหมดทดสอบ</span> ข้อมูลการเงินจำลองและ Stripe ทดสอบ ไม่มีการตัดเงินหรือโอนเงินจริง</p>
      <div v-if="error" class="feedback error" role="alert"><strong>ยังแสดงข้อมูลการเงินไม่ได้</strong><p>{{ error }}</p><button type="button" class="button secondary" @click="load">ลองโหลดอีกครั้ง</button></div>
      <div v-if="loading" class="finance-loading" role="status"><span class="loading-symbol" aria-hidden="true">…</span> กำลังโหลดข้อมูลการเงินล่าสุด</div>
      <template v-else-if="summary">
        <section v-if="!transactionsOnly" aria-labelledby="lifetime-title"><div class="section-heading"><h2 id="lifetime-title">ภาพรวมตลอดการใช้งาน</h2><span class="muted">ยอดส่วนนี้ไม่เปลี่ยนตามตัวกรองวันที่</span></div>
          <div class="balance-layout"><div class="balance-card"><span class="balance-label">{{ isHirer ? 'ยอดชำระสะสมทั้งหมด' : 'ค่าจ้างสะสมที่บันทึกจ่ายแล้ว' }}</span><p class="balance-amount">{{ amount(lifetime.total) }}</p><p class="balance-description">{{ isHirer ? 'รวมยอดชำระที่ยืนยันแล้วและยังไม่คืนเงิน รวมรายการที่พักรอส่งมอบงาน' : 'นับเมื่อผู้ดูแลบันทึกจ่าย พร้อมหลักฐานและวันที่จ่ายแล้วเท่านั้น' }}</p><span class="balance-note">{{ isHirer ? 'ไม่รวมยอดรอชำระ รอตรวจสลิป และยอดคืนแล้ว' : 'ยอดรอจ่ายด้านล่างยังไม่รวมในจำนวนนี้' }}</span></div><aside class="next-card"><span class="eyebrow">ทำอะไรต่อดี?</span><h3>{{ nextAction.title }}</h3><p class="muted">{{ nextAction.text }}</p><RouterLink :to="jobsPath" class="button primary">{{ nextAction.label }} <span aria-hidden="true">→</span></RouterLink><RouterLink v-if="!isHirer" to="/profile" class="profile-link">ตรวจข้อมูลบัญชีรับเงินของฉัน</RouterLink></aside></div>
          <div class="status-grid"><article v-for="card in statusCards" :key="card.label" class="status-card" :class="card.tone"><span class="status-dot" aria-hidden="true" /><h3>{{ card.label }}</h3><strong>{{ amount(card.amount) }}</strong><p>{{ card.hint }}</p></article></div>
          <details class="balance-breakdown"><summary>ดูยอดแยกตามสถานะทั้งหมด</summary><dl><div v-for="[key, label] in breakdown" :key="key"><dt>{{ label }}</dt><dd>{{ amount(lifetime[key]) }}</dd></div></dl></details>
        </section>
      </template>
      <section class="report-section" aria-labelledby="period-title"><div class="section-heading"><h2 id="period-title">{{ transactionsOnly ? 'ช่วงเวลาของประวัติรายการ' : 'สรุปตามช่วงเวลา' }}</h2><span v-if="summary && !loading" class="range-label">{{ summary.rangeLabel }}</span></div><form @submit.prevent="load"><FinancePeriod v-model="filters" :disabled="loading"><button class="button primary" type="submit">{{ loading ? 'กำลังโหลด…' : 'แสดงรายการ' }}</button></FinancePeriod></form>
        <div v-if="summary && !loading && !transactionsOnly" class="period-metrics"><div><span>{{ isHirer ? 'ชำระในช่วงเวลานี้' : 'บันทึกจ่ายในช่วงเวลานี้' }}</span><strong>{{ amount(summary.period?.total) }}</strong></div><div><span>งานที่ตรวจรับแล้วในช่วงเวลานี้</span><strong>{{ summary.period?.completedJobs || 0 }} <small>งาน</small></strong></div><div><span>{{ isHirer ? 'ค่าบริการที่รวมในยอดชำระ' : 'ค่าธรรมเนียมที่หักจากค่าจ้าง' }}</span><strong>{{ amount(summary.period?.fees) }}</strong></div></div><p class="muted period-note">{{ isHirer ? 'ยอดชำระอิงวันที่ยืนยันรับชำระ ส่วนจำนวนงานอิงวันที่ตรวจรับงาน' : 'ยอดค่าจ้างอิงวันที่ผู้ดูแลบันทึกจ่าย ส่วนจำนวนงานอิงวันที่ผู้ว่าจ้างตรวจรับ' }}</p>
      </section>
      <section v-if="summary && !loading" class="transaction-section" aria-labelledby="transactions-title">
        <div class="section-heading"><div><h2 id="transactions-title">{{ isHirer ? 'รายการที่ยืนยันชำระแล้ว' : 'รายการค่าจ้างที่บันทึกจ่ายแล้ว' }}</h2><p class="muted">{{ isHirer ? 'รายการในช่วงวันที่รับชำระ ไม่รวมยอดที่คืนเงินแล้ว' : 'แสดงเฉพาะรายการที่ผู้ดูแลบันทึกจ่ายและมีหลักฐานแล้ว' }}</p></div><RouterLink v-if="!transactionsOnly" :to="allTransactionsRoute" class="all-link">ดูประวัติทั้งหมด <span aria-hidden="true">→</span></RouterLink></div>
        <label v-if="transactionsOnly" class="search-field"><span>ค้นหาชื่องานหรือสถานะในช่วงเวลานี้</span><input v-model="search" type="search" placeholder="ค้นหาชื่องาน หรือสถานะรายการ" /></label>
        <p class="transaction-count" role="status">{{ transactionsOnly ? `พบ ${filtered.length} รายการ` : `แสดง ${rows.length} จาก ${transactions.length} รายการ` }} · {{ summary.rangeLabel }}</p>
        <div v-if="!rows.length" class="empty-state"><span class="empty-symbol" aria-hidden="true">↔</span><h3>{{ search.trim() ? 'ไม่พบรายการที่ค้นหา' : isHirer ? 'ยังไม่มีรายการชำระในช่วงนี้' : 'ยังไม่มีค่าจ้างที่บันทึกจ่ายในช่วงนี้' }}</h3><p>{{ search.trim() ? 'ลองเปลี่ยนคำค้น หรือเลือกช่วงเวลาอื่น' : isHirer ? 'ลองเลือกช่วงเวลาอื่น หรือเปิดงานของคุณเพื่อตรวจสถานะการชำระ' : 'หากงานเสร็จแต่ยังรอจ่าย ให้ติดตามจากงานของฉัน ยอดนั้นยังไม่แสดงเป็นรายรับแล้ว' }}</p><button v-if="search.trim()" class="button secondary" type="button" @click="search = ''">ล้างคำค้น</button><RouterLink v-else :to="jobsPath" class="button secondary">ไปที่งานของฉัน</RouterLink></div>
        <ul v-else class="transactions"><li v-for="tx in rows" :key="tx.id" class="transaction-card">
          <div class="transaction-top"><span class="transaction-symbol" aria-hidden="true">{{ isHirer ? '↗' : '↙' }}</span><div class="transaction-title"><h3>{{ tx.jobTitle }}</h3><span class="mode-label">{{ paymentModeLabel(tx.paymentMode) }}</span></div><div class="transaction-amount"><span>{{ isHirer ? 'ยอดชำระ' : 'ค่าจ้างสุทธิ' }}</span><strong>{{ amount(tx.amount) }}</strong></div></div>
          <div class="transaction-meta"><span class="payment-badge" :class="paymentInfo(tx).tone">{{ paymentInfo(tx).label }}</span><time>{{ isHirer ? 'ชำระเมื่อ' : 'บันทึกจ่ายเมื่อ' }} {{ dateTime(tx.date) }}</time></div><p class="transaction-hint">{{ paymentInfo(tx).hint }}</p>
          <div class="transaction-actions"><RouterLink v-if="tx.jobId" :to="{ name: isHirer ? 'hirer-mock-payment' : 'worker-job-tracking', params: { id: tx.jobId } }" class="button primary">{{ isHirer ? 'ดูการชำระเงิน' : 'ดูงานและค่าจ้าง' }}</RouterLink><RouterLink v-if="isHirer && tx.jobId" :to="{ name: 'hirer-job-detail', params: { id: tx.jobId } }" class="button secondary">รายละเอียดงาน</RouterLink><span v-if="!tx.jobId" class="muted">ไม่สามารถเปิดงานที่ถูกลบได้</span><button v-if="evidenceFor(tx).length" class="button secondary evidence-toggle" type="button" :aria-expanded="expandedSlip === tx.id" :aria-controls="`evidence-${tx.id}`" @click="expandedSlip = expandedSlip === tx.id ? null : tx.id">{{ expandedSlip === tx.id ? 'ซ่อนหลักฐาน' : 'ดูหลักฐาน' }}</button></div>
          <div v-if="expandedSlip === tx.id" :id="`evidence-${tx.id}`" class="evidence-panel"><section v-for="item in evidenceFor(tx)" :key="item.direction"><h4>{{ item.label }}</h4><PaymentSlipImage :payment-id="tx.id" :direction="item.direction" /></section></div>
        </li></ul>
        <nav v-if="transactionsOnly && totalPages > 1" class="pagination" aria-label="หน้าประวัติการชำระเงิน"><button type="button" class="button secondary" :disabled="page === 1" @click="page--; expandedSlip = null">ก่อนหน้า</button><span role="status">หน้า {{ page }} / {{ totalPages }}</span><button type="button" class="button secondary" :disabled="page >= totalPages" @click="page++; expandedSlip = null">ถัดไป</button></nav>
      </section>
      <RouterLink class="home-link" :to="transactionsOnly ? (isHirer ? '/hirer/payment' : '/worker/payment') : home">{{ transactionsOnly ? 'กลับหน้าภาพรวมการเงิน' : 'กลับหน้าแรก' }}</RouterLink>
    </div>
  </main>
</template>

<style scoped>
.payment-page{min-height:100vh;background:var(--jd-canvas);color:var(--jd-ink)}
.finance-content{max-width:1120px;margin:auto;padding:32px 24px 48px;display:grid;gap:26px}
.finance-heading,.section-heading{display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px}
.finance-heading h2{margin:6px 0 8px;font-size:clamp(1.4rem,3vw,1.9rem);line-height:1.5}.eyebrow{margin:0;font-size:.8125rem;font-weight:700;color:var(--jd-brand)}
.muted{margin:6px 0 0;color:var(--jd-muted);font-size:.875rem;line-height:1.8}
.amount-toggle{min-height:44px;padding:10px 14px;font:inherit;font-size:.875rem;border:1px solid var(--jd-input-border);border-radius:12px;background:white;color:var(--jd-ink);cursor:pointer}
.test-notice{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0;padding:12px 16px;border-radius:12px;background:var(--jd-accent-soft);color:var(--jd-warning);font-size:.8125rem;line-height:1.8}.test-notice span{font-weight:700}
.section-heading{align-items:center;margin-bottom:16px}.section-heading h2{margin:0;font-size:1.0625rem}
.balance-layout{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:20px}
.balance-card{display:flex;flex-direction:column;justify-content:center;padding:30px;border:1px solid #e8b7a7;border-radius:22px;background:var(--jd-peach-soft)}
.balance-label{font-size:1rem;font-weight:600}.balance-amount{margin:12px 0;font-size:clamp(2rem,4vw,2.75rem);line-height:1.4;font-weight:800;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.balance-description{margin:0 0 12px;font-size:.875rem;line-height:1.8}.balance-note{color:var(--jd-muted);font-size:.8125rem;line-height:1.8}
.next-card{display:flex;align-items:flex-start;flex-direction:column;padding:24px;border:1px solid var(--jd-line);border-radius:22px;background:white}.next-card h3{margin:8px 0 0;font-size:1.125rem;line-height:1.6}.next-card .button{margin-top:18px}.profile-link{display:inline-flex;min-height:44px;align-items:center;margin-top:4px;color:var(--jd-brand);font-size:.8125rem;text-underline-offset:4px}
.status-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:18px}.status-card{display:flex;flex-direction:column;padding:18px;border:1px solid var(--jd-line);border-radius:16px;background:white}.status-dot{width:8px;height:8px;border-radius:50%;margin-bottom:12px;background:var(--jd-muted)}.status-card.warning .status-dot{background:var(--jd-warning)}.status-card.info .status-dot{background:var(--jd-info)}
.status-card h3{margin:0;font-size:.875rem;line-height:1.7;font-weight:600}.status-card strong{margin-top:auto;padding-top:12px;font-size:1.25rem;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.status-card p{margin:8px 0 0;color:var(--jd-muted);font-size:.8125rem;line-height:1.7}
.balance-breakdown{margin-top:14px;border:1px solid var(--jd-line);border-radius:14px;background:white}.balance-breakdown summary{min-height:48px;padding:14px 18px;font-weight:600;font-size:.875rem;cursor:pointer}.balance-breakdown dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 24px;padding:0 18px 14px;margin:0}.balance-breakdown dl div{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid var(--jd-line);font-size:.8125rem}dd{margin:0;font-weight:700;white-space:nowrap}
.report-section,.transaction-section{padding:24px;border:1px solid var(--jd-line);border-radius:20px;background:white;min-width:0}.range-label{color:var(--jd-muted);font-size:.8125rem}
.period-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:20px}.period-metrics>div{display:flex;flex-direction:column;gap:8px;border-right:1px solid var(--jd-line);padding-right:12px}.period-metrics>div:last-child{border:0}.period-metrics span{color:var(--jd-muted);font-size:.8125rem;line-height:1.7}.period-metrics strong{font-size:1.3125rem;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.period-metrics small{font-size:.875rem;font-weight:400}.period-note{font-size:.8125rem;padding-top:14px}
.all-link{display:inline-flex;min-height:44px;align-items:center;gap:10px;color:var(--jd-brand);font-size:.875rem;font-weight:600;text-decoration:none}.search-field{display:grid;gap:8px;font-size:.875rem}.search-field input{min-height:48px;width:100%;border:1px solid var(--jd-input-border);border-radius:12px;padding:10px 14px;font:inherit;background:white;color:var(--jd-ink)}.transaction-count{margin:16px 0;font-size:.8125rem;color:var(--jd-muted)}
.transactions{display:grid;gap:14px;padding:0;margin:0;list-style:none}.transaction-card{border:1px solid var(--jd-line);border-radius:16px;padding:20px;min-width:0}.transaction-top{display:flex;align-items:flex-start;gap:14px}.transaction-symbol{display:grid;place-items:center;width:42px;height:42px;flex-shrink:0;border-radius:12px;background:var(--jd-accent-soft);font-size:1.5rem}.transaction-title{flex:1;min-width:0}.transaction-title h3{margin:0 0 4px;font-size:1rem;line-height:1.7;overflow-wrap:anywhere}.mode-label{color:var(--jd-muted);font-size:.75rem}.transaction-amount{display:grid;gap:4px;text-align:right}.transaction-amount span{color:var(--jd-muted);font-size:.75rem}.transaction-amount strong{font-size:1.125rem;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.transaction-meta{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin-top:16px}.transaction-meta time{color:var(--jd-muted);font-size:.75rem}.payment-badge{display:inline-block;border-radius:8px;padding:5px 10px;font-size:.75rem;font-weight:600;line-height:1.6;background:var(--jd-subtle);color:var(--jd-muted)}.payment-badge.warning{background:var(--jd-warning-soft);color:var(--jd-warning)}.payment-badge.success{background:var(--jd-success-soft);color:var(--jd-success)}.payment-badge.info{background:var(--jd-info-soft);color:var(--jd-info)}.payment-badge.danger{background:var(--jd-danger-soft);color:var(--jd-danger)}.transaction-hint{margin:10px 0 16px;color:var(--jd-muted);font-size:.8125rem;line-height:1.8}
.transaction-actions{display:flex;flex-wrap:wrap;gap:8px}.button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:46px;padding:10px 16px;border-radius:10px;font:inherit;font-size:.875rem;font-weight:600;text-decoration:none;cursor:pointer;line-height:1.6}.primary{color:white;background:var(--jd-brand);border:1px solid var(--jd-brand)}.primary:hover{background:var(--jd-brand-hover)}.secondary{color:var(--jd-ink);background:white;border:1px solid var(--jd-input-border)}.secondary:hover{background:var(--jd-subtle)}.button:disabled{cursor:default;color:var(--jd-muted);border-color:var(--jd-line);background:var(--jd-subtle)}
.evidence-panel{display:grid;gap:16px;padding:16px;margin-top:16px;border-radius:12px;background:var(--jd-canvas)}.evidence-panel h4{margin:0;font-size:.875rem}.pagination{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:20px;font-size:.875rem}
.empty-state{display:grid;justify-items:center;text-align:center;padding:30px 16px;border:1px dashed var(--jd-input-border);border-radius:14px}.empty-symbol{display:grid;place-items:center;width:52px;height:52px;border-radius:16px;background:var(--jd-accent-soft);font-size:1.5rem}.empty-state h3{margin:16px 0 0;font-size:1rem}.empty-state p{max-width:440px;margin:8px 0 18px;color:var(--jd-muted);font-size:.875rem;line-height:1.8}
.finance-loading{display:flex;align-items:center;gap:12px;min-height:160px;justify-content:center;background:white;border:1px solid var(--jd-line);border-radius:20px;color:var(--jd-muted)}.loading-symbol{font-size:2rem}.feedback{padding:20px;border-radius:16px;line-height:1.8}.feedback p{font-size:.875rem}.error{background:var(--jd-danger-soft);color:var(--jd-danger)}.home-link{display:flex;align-items:center;justify-content:center;min-height:44px;color:var(--jd-brand);font-size:.875rem;text-underline-offset:4px}
@media(max-width:900px){.status-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.balance-layout{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}}
@media(max-width:600px){.finance-content{padding:24px 16px 32px;gap:22px}.balance-layout{grid-template-columns:1fr}.balance-card{padding:24px}.report-section,.transaction-section{padding:18px}.balance-breakdown dl{grid-template-columns:1fr}.period-metrics{grid-template-columns:1fr;gap:12px}.period-metrics>div{flex-direction:row;align-items:center;justify-content:space-between;gap:12px;border-right:0;border-bottom:1px solid var(--jd-line);padding:0 0 12px}.period-metrics span{max-width:60%}.period-metrics strong{font-size:1.125rem;text-align:right}.transaction-card{padding:16px}.transaction-top{flex-wrap:wrap;gap:10px}.transaction-amount{width:100%;margin-top:2px;text-align:left;padding-left:52px}.transaction-actions .button{flex:1 1 100%}.status-card{padding:14px}.status-card strong{font-size:1.0625rem}.status-grid{gap:10px}}
</style>
