const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser } = require('./ui-browser.cjs');
const { fixture, user, setContext } = require('./check-all-pages-ui.cjs');
const { auditAccessibility } = require('./ui-accessibility.cjs');
const output = path.resolve('docs/ui-review/tutorial');
fs.mkdirSync(output, { recursive: true });
let browser;
const checks = [];

(async () => {
  browser = await launchBrowser(fixture);
  const { evaluate, send, until, delay } = browser;
  const homes = { hirer: '/hirer', worker: '/worker/feed', admin: '/admin/dashboard' };
  const session = (role, id = 'tutorial-fixture') => ({ token: 'isolated-tutorial-fixture', user: { ...user, _id: id, currentRole: role === 'admin' ? 'hirer' : role, isAdmin: role === 'admin' } });
  async function visit(role, route = homes[role], id) {
    setContext(role, route);
    await browser.navigate(route, session(role, id));
  }
  async function click(selector) { await evaluate(`{const el=document.querySelector(${JSON.stringify(selector)});el.focus();el.click();}`); await delay(80); }
  async function key(key, shiftKey = false) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, modifiers: shiftKey ? 8 : 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key }); await delay(30); }
  const focusedInside = `!!document.querySelector('.tutorial-panel')?.contains(document.activeElement)`;
  // Include the teleported tutorial in the existing text contrast/target-size audit.
  const audit = auditAccessibility.toString().replace("'.app-shell *, .notification-panel, .notification-panel *'", "'.app-shell *, .notification-panel, .notification-panel *, .tutorial-panel, .tutorial-panel *'");

  for (const role of ['hirer', 'worker', 'admin']) {
    await visit(role);
    await until(`!!document.querySelector('.tutorial-panel')`);
    assert.equal(await evaluate(`document.querySelector('.tutorial-role').textContent.trim()`), { hirer: 'ผู้ว่าจ้าง', worker: 'ผู้รับจ้าง', admin: 'ผู้ดูแลระบบ' }[role]);
    assert(await evaluate(`document.getElementById('app').inert`));
    assert(await evaluate(focusedInside));
    for (const width of [320, 390, 768, 1440]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 840, deviceScaleFactor: 1, mobile: false });
      for (let index = 0; index < 5; index++) {
        await click(`.tutorial-progress li:nth-child(${index + 1}) button`);
        assert(await evaluate(`document.documentElement.scrollWidth <= innerWidth && document.querySelector('.tutorial-panel').getBoundingClientRect().right <= innerWidth`), `${role} step ${index + 1}: overflow at ${width}`);
        const footer = await evaluate(`(()=>{const r=document.querySelector('.tutorial-footer').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:innerHeight}})()`);
        assert(footer.top >= 0 && footer.bottom <= footer.height, `${role}: footer outside viewport`);
        assert.deepEqual(await evaluate(`(${audit})()`), { contrast: [], unnamed: [], smallTargets: [] }, `${role} step ${index + 1}: accessibility ${width}`);
      }
      await click('.tutorial-progress li:first-child button');
      if (width === 390 || width === 1440) {
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(output, `${role}-${width}.png`), Buffer.from(shot.data, 'base64'));
      }
    }
    // Focus cycles within the dialog and Escape dismisses it.
    await evaluate(`document.querySelector('.tutorial-close').focus()`);
    await key('Tab', true); assert(await evaluate(focusedInside));
    await key('Tab'); assert(await evaluate(`document.activeElement===document.querySelector('.tutorial-close')`));
    await key('Escape'); await until(`!document.querySelector('.tutorial-panel')`);
    assert.equal(await evaluate(`document.getElementById('app').inert`), false);
    await visit(role);
    assert.equal(await evaluate(`!!document.querySelector('.tutorial-panel')`), false, `${role}: dismissed guide must stay dismissed after reload`);
    await click('header button');
    await until(`!!document.querySelector('.role-drawer, .drawer')`);
    const tutorialButton = role === 'admin' ? '.tutorial-btn' : '.tutorial-link';
    assert(await evaluate(`document.querySelector(${JSON.stringify(tutorialButton)}).nextElementSibling.textContent.includes('ออกจากระบบ')`), 'Guide immediately precedes Logout');
    await click(tutorialButton); await until(`!!document.querySelector('.tutorial-panel')`);
    await key('Escape'); await until(`!document.querySelector('.tutorial-panel')`);
    assert(await evaluate(`document.activeElement===document.querySelector('header button')`), `${role}: focus returns to menu trigger`);
    assert.notEqual(await evaluate(`document.body.style.overflow`), 'hidden');
    await click('header button');
    await until(`!!document.querySelector('.role-drawer, .drawer')`);
    await click(tutorialButton); await until(`!!document.querySelector('.tutorial-panel')`);
    assert(await evaluate(`document.querySelector('.tutorial-meta').textContent.includes('1 จาก 5')`));
    await click('.tutorial-primary');
    assert(await evaluate(`document.querySelector('.tutorial-meta').textContent.includes('2 จาก 5')`));
    await click('.tutorial-secondary');
    assert(await evaluate(`document.querySelector('.tutorial-meta').textContent.includes('1 จาก 5')`));
    await click('.tutorial-progress li:last-child button');
    await click('.tutorial-primary');
    await until(`!document.querySelector('.tutorial-panel')`);
    const expected = { hirer: '/hirer/post-job', worker: '/worker/feed', admin: '/admin/posts' }[role];
    await until(`location.pathname===${JSON.stringify(expected)}`);
    assert.equal(await evaluate(`document.getElementById('app').inert`), false);
    checks.push(`${role}: first visit, all steps at 4 widths, focus, replay, persistence, and start action`);
  }
  await visit('hirer', '/hirer/my-jobs/job-1/mock-payment', 'direct-payment-user');
  assert.equal(await evaluate(`!!document.querySelector('.tutorial-panel')`), false, 'Do not interrupt checkout return/detail routes');
  await visit('hirer', '/hirer', 'another-member');
  await until(`!!document.querySelector('.tutorial-panel')`);
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    assert(await evaluate(`(()=>{const p=document.querySelector('.tutorial-panel').getBoundingClientRect(),f=document.querySelector('.tutorial-footer').getBoundingClientRect(),c=document.querySelector('.tutorial-content');return p.top>=0&&p.bottom<=innerHeight&&f.bottom<=innerHeight&&c.clientHeight>0&&document.documentElement.scrollWidth<=innerWidth})()`), 'Short/landscape viewport keeps content scrollable and controls visible');
  }
  await click('.tutorial-skip');
  await visit('worker', '/worker/feed', 'another-member');
  await until(`!!document.querySelector('.tutorial-panel')`);
  await click('.tutorial-skip');
  checks.push('Separate accounts and roles; payment pages not interrupted; skip works');
  assert.deepEqual(browser.unknown, []);
  assert.deepEqual(browser.errors, []);
  assert.deepEqual(browser.mutations, [], 'Guide must not mutate application API data');
  fs.writeFileSync(path.join(output, 'checks.json'), JSON.stringify({ fixtureData: true, checks, errors: browser.errors, unknown: browser.unknown, mutations: browser.mutations }, null, 2));
  console.log(JSON.stringify({ checks, screenshots: output }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); });
