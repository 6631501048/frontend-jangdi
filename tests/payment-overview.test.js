import test from 'node:test';
import assert from 'node:assert/strict';
import { mount, find, text, fire, flush, input, walk } from './helpers/vueHost.js';
import { resetApi, calls } from './helpers/adminApi.js';
import { route } from './helpers/adminRouter.js';
import PaymentOverview from '../src/components/PaymentOverview.vue';
import { paymentPresentation, visiblePaymentEvidence } from '../src/services/paymentPresentation.js';

const overview = () => ({
  rangeLabel: 'เดือนทดสอบ',
  lifetime: { total: 1200, pending: 100, slip_rejected: 50, awaiting_verification: 70, held: 300, payout_pending: 200, disputed: 80, refund_pending: 90, refunded: 40 },
  period: { total: 500, completedJobs: 2, fees: 35 },
  transactions: [{ id: 'pay1', jobId: 'job1', jobTitle: 'งานทำความสะอาด', amount: 500, date: '2026-12-01T12:00:00Z', status: 'released', paymentMode: 'stripe_test', hasPayoutSlip: true }],
});
test.beforeEach(() => { route.query = {}; route.path = '/hirer/payment'; route.params = {}; });

test('hirer overview separates lifetime from period totals and names the next action', async () => {
  resetApi({ get: async () => ({ data: overview() }) });
  const view = await mount(PaymentOverview, { role: 'hirer' });
  try {
    assert(text(view.root).includes('ยอดชำระสะสมทั้งหมด'));
    assert(text(view.root).includes('ยอดส่วนนี้ไม่เปลี่ยนตามตัวกรองวันที่'));
    assert(text(view.root).includes('มีรายการรอคุณดำเนินการ'));
    assert(text(view.root).includes('฿ 150.00'));
    assert(text(view.root).includes('฿ 170.00'));
    assert.deepEqual(calls[0].args[0], { params: { period: 'month', start: '', end: '' } });
    assert.equal(calls.some(c => c.method !== 'get'), false);
  } finally { view.unmount(); }
});

test('worker empty history does not imply pending wages were paid or that no work exists', async () => {
  const data = overview(); data.transactions = []; data.lifetime.total = 0;
  resetApi({ get: async () => ({ data }) });
  const view = await mount(PaymentOverview, { role: 'worker' });
  try {
    const content = text(view.root);
    assert(content.includes('ค่าจ้างสะสมที่บันทึกจ่ายแล้ว'));
    assert(content.includes('รอผู้ดูแลจ่าย'));
    assert(content.includes('ยังไม่มีค่าจ้างที่บันทึกจ่ายในช่วงนี้'));
    assert(content.includes('ยอดนั้นยังไม่แสดงเป็นรายรับแล้ว'));
    assert.equal(content.includes('รอคุณชำระ'), false);
  } finally { view.unmount(); }
});

test('worker evidence reveals only payout even if other evidence flags arrive', async () => {
  const data = overview(); data.transactions[0].hasInboundSlip = true; data.transactions[0].hasRefundSlip = true;
  resetApi({ get: async url => url === '/payments/overview' ? { data } : { data: new Blob(['image'], { type: 'image/png' }) } });
  const view = await mount(PaymentOverview, { role: 'worker' });
  try {
    fire(find(view.root, 'button', 'ดูหลักฐาน'), 'click'); await flush();
    assert(calls.some(c => c.url === '/payments/pay1/slips/payout'));
    assert.equal(calls.some(c => /slips\/(inbound|refund)$/.test(c.url)), false);
  } finally { view.unmount(); }
});

test('hide amounts masks every monetary value and collapses evidence', async () => {
  resetApi({ get: async () => ({ data: overview() }) });
  const view = await mount(PaymentOverview, { role: 'hirer' });
  try {
    fire(find(view.root, 'button', 'ซ่อนยอดเงิน'), 'click'); await flush();
    assert.equal(text(view.root).includes('฿'), false);
    assert(text(view.root).includes('••••••'));
    fire(find(view.root, 'button', 'แสดงยอดเงิน'), 'click'); await flush();
    assert(text(view.root).includes('฿ 1,200.00'));
  } finally { view.unmount(); }
});

test('history search resets pagination and identifies no matching result', async () => {
  const data = overview(); data.transactions = Array.from({ length: 10 }, (_, i) => ({ ...data.transactions[0], id: `p${i}`, jobId: `j${i}`, jobTitle: `รายการ-${i}`, date: `2026-12-${String(i + 1).padStart(2, '0')}T12:00:00Z` }));
  resetApi({ get: async () => ({ data }) });
  const view = await mount(PaymentOverview, { role: 'worker', transactionsOnly: true });
  try {
    assert.equal(walk(view.root).filter(n => n.tag === 'li').length, 8);
    fire(find(view.root, 'button', 'ถัดไป'), 'click'); await flush();
    assert(text(view.root).includes('หน้า 2 / 2'));
    await input(find(view.root, 'input'), 'รายการ-9');
    assert.equal(walk(view.root).filter(n => n.tag === 'li').length, 1);
    await input(find(view.root, 'input'), 'ไม่พบแน่นอน');
    assert(text(view.root).includes('ไม่พบรายการที่ค้นหา'));
    fire(find(view.root, 'button', 'ล้างคำค้น'), 'click'); await flush();
    assert(text(view.root).includes('หน้า 1 / 2'));
  } finally { view.unmount(); }
});

test('failed load shows retry instead of invented zero totals and recovers', async () => {
  let fail = true;
  resetApi({ get: async () => { if (fail) throw { response: { data: { message: 'ลองใหม่ภายหลัง' } } }; return { data: overview() }; } });
  const view = await mount(PaymentOverview, { role: 'hirer' });
  try {
    assert(text(view.root).includes('ลองใหม่ภายหลัง'));
    assert.equal(text(view.root).includes('฿ 0.00'), false);
    fail = false; fire(find(view.root, 'button', 'ลองโหลดอีกครั้ง'), 'click'); await flush();
    assert(text(view.root).includes('฿ 1,200.00'));
  } finally { view.unmount(); }
});

test('role-aware statuses preserve the boundary between released records and proof of payout', () => {
  assert.equal(paymentPresentation('released', 'worker', false).tone, 'warning');
  assert.equal(paymentPresentation('released', 'worker', true).tone, 'success');
  assert(paymentPresentation('refunded', 'worker').hint.includes('ไม่ถือเป็นค่าจ้าง'));
  assert.deepEqual(visiblePaymentEvidence({ hasInboundSlip: true, hasPayoutSlip: true, hasRefundSlip: true }, 'worker').map(x => x.direction), ['payout']);
});

test('a previous period response cannot overwrite a newer route-selected period', async () => {
  let resolveOld, count = 0;
  resetApi({ get: async () => {
    count++;
    if (count === 1) return new Promise(resolve => { resolveOld = resolve; });
    return { data: { ...overview(), rangeLabel: 'ช่วงเวลาใหม่ทั้งหมด' } };
  } });
  const view = await mount(PaymentOverview, { role: 'hirer' });
  try {
    route.query = { period: 'all' }; await flush();
    assert(text(view.root).includes('ช่วงเวลาใหม่ทั้งหมด'));
    resolveOld({ data: { ...overview(), rangeLabel: 'ข้อมูลเก่าที่ตอบช้า' } }); await flush();
    assert.equal(text(view.root).includes('ข้อมูลเก่าที่ตอบช้า'), false);
    assert.deepEqual(calls.at(-1).args[0].params, { period: 'all', start: '', end: '' });
  } finally { view.unmount(); }
});
