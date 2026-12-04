import test from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import { hasSeenTutorial, markTutorialSeen, shouldStartTutorial, tutorialGuides, tutorialRole, tutorialStorageKey } from '../src/services/tutorial.js';
import { useTutorialStore } from '../src/stores/tutorial.js';

let storage;
test.beforeEach(() => {
  storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) } });
  setActivePinia(createPinia());
});

test('first-use guide opens only on the correct home after member onboarding', () => {
  const user = { _id: 'eligibility', currentRole: 'hirer', isProfileComplete: true };
  assert.equal(shouldStartTutorial(user, true, '/hirer'), true);
  for (const path of ['/login', '/register', '/hirer/post-job', '/hirer/my-jobs/1/mock-payment', '/worker/feed']) assert.equal(shouldStartTutorial(user, true, path), false);
  assert.equal(shouldStartTutorial(user, false, '/hirer'), false);
  assert.equal(shouldStartTutorial({ ...user, isProfileComplete: false }, true, '/hirer'), false);
  assert.equal(shouldStartTutorial(null, true, '/hirer'), false);
  assert.equal(shouldStartTutorial({ ...user, currentRole: 'worker' }, true, '/worker/feed'), true);
  assert.equal(shouldStartTutorial({ ...user, isAdmin: true, isProfileComplete: false }, true, '/admin/dashboard'), true);
});

test('dismissal is scoped to account and role and persisted in browser storage', () => {
  markTutorialSeen('member-a', 'hirer');
  assert.equal(storage.get(tutorialStorageKey('member-a', 'hirer')), 'seen');
  assert.equal(hasSeenTutorial('member-a', 'hirer'), true);
  assert.equal(hasSeenTutorial('member-a', 'worker'), false);
  assert.equal(hasSeenTutorial('member-b', 'hirer'), false);
  assert.equal(shouldStartTutorial({ _id: 'member-a', currentRole: 'hirer', isProfileComplete: true }, true, '/hirer'), false);
});

test('storage failures do not break the guide or repeatedly prompt during this session', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Storage blocked'); } });
  assert.equal(hasSeenTutorial('no-storage', 'worker'), false);
  assert.doesNotThrow(() => markTutorialSeen('no-storage', 'worker'));
  assert.equal(hasSeenTutorial('no-storage', 'worker'), true);
});

test('manual replay resets to the first step even after completion', () => {
  const guide = useTutorialStore();
  const user = { _id: 'replay', currentRole: 'worker' };
  guide.open(user, '/worker/jobs');
  guide.stepIndex = 4;
  guide.dismiss();
  assert.equal(hasSeenTutorial('replay', 'worker'), true);
  guide.open(user, '/worker/jobs');
  assert.equal(guide.isOpen, true);
  assert.equal(guide.stepIndex, 0);
  assert.equal(guide.openedAtPath, '/worker/jobs');
  assert.equal(guide.role, 'worker');
  guide.dismiss();
});

test('session teardown does not mark the guide read for a different account', () => {
  const guide = useTutorialStore();
  guide.open({ _id: 'interrupted', currentRole: 'hirer' }, '/hirer');
  guide.dismiss(false);
  assert.equal(hasSeenTutorial('interrupted', 'hirer'), false);
  assert.equal(guide.isOpen, false);
  assert.equal(tutorialRole({ isAdmin: true, currentRole: 'worker' }), 'admin');
  for (const role of ['hirer', 'worker', 'admin']) {
    assert.equal(tutorialGuides[role].steps.length, 5);
    assert(tutorialGuides[role].actions.every(action => action.path.startsWith(role === 'admin' ? '/admin' : `/${role}`)));
  }
});
