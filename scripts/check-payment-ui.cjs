const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser } = require('./ui-browser.cjs');
const { fixture: baseFixture, user, setContext } = require('./check-all-pages-ui.cjs');
const { auditAccessibility } = require('./ui-accessibility.cjs');
const output = path.resolve('docs/ui-review/payments');
fs.mkdirSync(output, { recursive: true });
let browser, role = 'hirer', empty = false, fail = false, detailStatus = 'pending';
const reads = [], reports = [];
let png;

function overview() {
  return {
    rangeLabel: '1–31 ธันวาคม 2569',
    lifetime: { total: role === 'hirer' ? 3480 : 2050, pending: 420, held: 800, payout_pending: 650, disputed: 200, refund_pending: 150, refunded: 180, awaiting_verification: 300, slip_rejected: 100 },
    period: { total: role === 'hirer' ? 1520 : 1200, completedJobs: 4, fees: role === 'hirer' ? 95 : 0 },
    transactions: empty ? [] : Array.from({ length: 11 }, (_, i) => ({
      id: `payment-${i}`, jobId: 'job-1', jobTitle: ['ทำความสะอาดห้องพักและจัดของช่วงบ่าย', 'รับเอกสารจากมหาวิทยาลัย', 'ติวคณิตศาสตร์ก่อนสอบ'][i % 3] + ` (${i + 1})`,
      amount: 200 + i * 25, date: `2026-12-${String(i + 1).padStart(2, '0')}T08:00:00Z`,
      status: role === 'worker' ? 'released' : ['held', 'payout_pending', 'released', 'disputed', 'refund_pending'][i % 5],
      paymentMode: 'stripe_test', hasPayoutSlip: role === 'worker' || i % 5 === 2,
      hasInboundSlip: role === 'hirer', hasRefundSlip: role === 'hirer',
    })),
  };
}
(async () => {
  browser = await launchBrowser(async (endpoint, url, request) => {
    reads.push(endpoint);
    if (endpoint === '/payments/overview') return fail ? { status: 503, body: { message: 'ระบบรายงานไม่พร้อม กรุณาลองใหม่' } } : { body: overview() };
    if (endpoint === '/payments/job-1/mock') return { body: { id: 'payment-1', status: detailStatus, paymentMode: 'stripe_test', amount: 350, platformFeeAmount: 24.5, totalDue: 374.5, netAmountToWorker: 350, refundAmount: 374.5, refundMethod: detailStatus === 'refund_pending' ? 'admin_transfer' : null, hasPayoutSlip: false } };
    if (endpoint === '/payments/stripe/status') return { body: { ready: true } };
    return baseFixture(endpoint, url, request);
  }, async (url, request) => {
    if (request.method === 'OPTIONS') return null;
    if (!/\/api\/payments\/[^/]+\/slips\//.test(url.pathname)) return null;
    reads.push(url.pathname.slice(4));
    return { contentType: 'image/png', base64: png };
  });
  const { evaluate, send, until, delay } = browser;
  png = await evaluate(`(()=>{const c=document.createElement('canvas');c.width=360;c.height=190;const x=c.getContext('2d');x.fillStyle='#fff4cf';x.fillRect(0,0,360,190);x.fillStyle='#100e04';x.font='18px sans-serif';x.fillText('TEST PAYMENT EVIDENCE',20,50);x.fillText('No real bank transfer',20,90);return c.toDataURL('image/png').split(',')[1]})()`);
  async function visit(nextRole, route) {
    role = nextRole; setContext(role, route);
    await browser.navigate(route, { token: 'isolated-payment-ui', user: { ...user, _id: 'payment-ui-user', currentRole: role === 'admin' ? 'hirer' : role, isAdmin: role === 'admin' } });
  }
  async function click(selector) { await evaluate(`{const el=document.querySelector(${JSON.stringify(selector)});el.focus();el.click();}`); await delay(70); }
  async function inspect(name, screenshot = true) {
    for (const width of [320, 390, 768, 1440]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 960, deviceScaleFactor: 1, mobile: false }); await delay(50);
      assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'), name + ' horizontal overflow ' + width);
      const a11y = await evaluate(`(${auditAccessibility.toString()})()`);
      assert.deepEqual(a11y, { contrast: [], unnamed: [], smallTargets: [] }, name + ' accessibility ' + width);
      if (screenshot && [390, 1440].includes(width)) {
        const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        fs.writeFileSync(path.join(output, `${name}-${width}.png`), Buffer.from(shot.data, 'base64'));
      }
    }
    await evaluate(`document.querySelector('main button:not([disabled])')?.focus()`);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab' });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' });
    assert(await evaluate(`!!document.activeElement.closest('main') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`), name + ' keyboard focus is visible');
    reports.push(name);
  }
  for (const r of ['hirer', 'worker']) {
    const readStart = reads.length;
    await visit(r, `/${r}/payment`); await until(`!!document.querySelector('.balance-card')`);
    await inspect(r + '-overview');
    await click('.amount-toggle'); assert.equal(await evaluate(`document.querySelector('main').innerText.includes('฿')`), false);
    await click('.amount-toggle');
    await click('.balance-breakdown summary'); await inspect(r + '-expanded-statuses', false);
    await click('.evidence-toggle'); await until(`!!document.querySelector('.evidence-panel img')`); await inspect(r + '-evidence', false);
    if (r === 'worker') {
      assert.equal(reads.slice(readStart).some(x => /slips\/(inbound|refund)$/.test(x)), false);
      assert(reads.slice(readStart).some(x => /slips\/payout$/.test(x)));
    }
    await click('.amount-toggle'); assert.equal(await evaluate(`!!document.querySelector('.evidence-panel')`), false); await click('.amount-toggle');
    // Draft filter edits must not silently change the history destination.
    await evaluate(`{const el=document.querySelector('.period select');el.value='all';el.dispatchEvent(new Event('change',{bubbles:true}));}`);
    assert(await evaluate(`document.querySelector('.all-link').search.includes('period=month')`));
    await evaluate(`document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`);
    await until(`document.querySelector('.all-link')?.search.includes('period=all')`);
    await click('.all-link'); await until(`!!document.querySelector('.search-field')`);
    assert.equal(await evaluate(`document.querySelector('.period select').value`), 'all');
    assert.equal(await evaluate(`document.querySelectorAll('.transaction-card').length`), 8);
    await inspect(r + '-history');
    await click('.pagination button:last-child'); assert.equal(await evaluate(`document.querySelectorAll('.transaction-card').length`), 3);
    await evaluate(`{const el=document.querySelector('input[type=search]');el.value='ไม่ตรงแน่นอน';el.dispatchEvent(new Event('input',{bubbles:true}));}`); await until(`!!document.querySelector('.empty-state')`);
    await inspect(r + '-no-search-result', false);
    await click('.empty-state button'); assert.equal(await evaluate(`document.querySelectorAll('.transaction-card').length`), 8);
    empty = true; await visit(r, `/${r}/payment`); await until(`!!document.querySelector('.empty-state')`); await inspect(r + '-empty', false); empty = false;
    fail = true; await visit(r, `/${r}/payment`); await until(`!!document.querySelector('.feedback.error')`); await inspect(r + '-error', false);
    fail = false; await click('.feedback button'); await until(`!!document.querySelector('.balance-card')`);
  }
  for (const status of ['pending', 'held', 'payout_pending', 'refund_pending']) {
    detailStatus = status;
    await visit('hirer', '/hirer/my-jobs/job-1/mock-payment'); await until(`!!document.querySelector('.payment-hero')`);
    await inspect('job-payment-' + status);
    assert.equal(await evaluate(`!!document.querySelector('.checkout-button')`), status === 'pending');
    if (status === 'refund_pending') assert.equal(await evaluate(`document.querySelector('main').innerText.includes('กำลังรอ Stripe ยืนยันการคืนเงิน')`), false);
    await click('.process-card summary'); await inspect('job-payment-' + status + '-steps', false);
  }
  await visit('admin', '/admin/payments'); await until(`!!document.querySelector('.queue-summary')`);
  await inspect('admin-queue');
  await click('.card-toggle'); await until(`!!document.querySelector('.payment-details')`); await inspect('admin-expanded');
  assert.deepEqual(browser.errors, []); assert.deepEqual(browser.unknown, []);
  assert.equal(browser.mutations.length, 0, 'Reviewing payment UI must not issue mutation requests');
  fs.writeFileSync(path.join(output, 'checks.json'), JSON.stringify({ fixtureData: true, reports, errors: browser.errors, unknown: browser.unknown, mutations: browser.mutations }, null, 2));
  console.log(JSON.stringify({ checked: reports.length, reports, output }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); });
