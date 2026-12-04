<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useTutorialStore } from '../stores/tutorial';
import { shouldStartTutorial, tutorialAccountId, tutorialGuides, tutorialRole } from '../services/tutorial';
import { useDialogFocus } from '../composables/useDialogFocus';
import JangDiMark from './JangDiMark.vue';

const auth = useAuthStore();
const tutorial = useTutorialStore();
const route = useRoute();
const router = useRouter();
const panel = ref(null);
const heading = ref(null);
const guide = computed(() => tutorialGuides[tutorial.role]);
const step = computed(() => guide.value.steps[tutorial.stepIndex]);
const lastStep = computed(() => tutorial.stepIndex === guide.value.steps.length - 1);
let appRoot;
let previousInert;
function restoreBackground() {
  if (appRoot) { appRoot.inert = previousInert; appRoot = null; }
}
// The modal is teleported outside #app, so background pages cannot take focus.
watch(() => tutorial.isOpen, (open) => {
  if (!open) { restoreBackground(); return; }
  appRoot = document.getElementById('app');
  if (appRoot) { previousInert = appRoot.inert; appRoot.inert = true; }
}, { flush: 'sync' });
onBeforeUnmount(restoreBackground);
const { onKeydown } = useDialogFocus(() => tutorial.isOpen, panel, () => tutorial.dismiss());

watch([
  () => auth.token, () => auth.user?._id || auth.user?.id,
  () => auth.user?.isAdmin, () => auth.isProfileComplete,
  () => auth.currentRole, () => route.path,
], () => {
  const accountId = tutorialAccountId(auth.user);
  if (tutorial.isOpen && (!auth.isLoggedIn || tutorial.accountId !== accountId || tutorial.role !== tutorialRole(auth.user) || tutorial.openedAtPath !== route.path)) {
    // Logout/account changes must not mark someone else's guide as read.
    tutorial.dismiss(auth.isLoggedIn && tutorial.accountId === accountId);
  }
  if (!tutorial.isOpen && shouldStartTutorial(auth.user, auth.isLoggedIn, route.path)) tutorial.open(auth.user, route.path);
}, { immediate: true, flush: 'post' });

async function goToStep(index) {
  tutorial.stepIndex = Math.max(0, Math.min(index, guide.value.steps.length - 1));
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  panel.value?.querySelector('.tutorial-content')?.scrollTo({ top: 0 });
}
function begin(path) {
  tutorial.dismiss();
  if (route.path !== path) router.push(path);
}
</script>

<template>
  <Teleport to="body">
    <div v-if="tutorial.isOpen" class="tutorial-backdrop">
      <section ref="panel" class="tutorial-panel" role="dialog" aria-modal="true" aria-labelledby="tutorial-title" aria-describedby="tutorial-intro" tabindex="-1" @keydown="onKeydown">
        <header class="tutorial-header">
          <JangDiMark />
          <div><p class="tutorial-eyebrow">ยินดีต้อนรับสู่ JangDi</p><h1 id="tutorial-title">คู่มือเริ่มใช้งาน</h1></div>
          <button type="button" class="tutorial-close" aria-label="ปิดคู่มือเริ่มใช้งาน" @click="tutorial.dismiss()">×</button>
        </header>
        <div class="tutorial-content">
          <p id="tutorial-intro" class="tutorial-intro">{{ guide.intro }}</p>
          <div class="tutorial-meta"><span class="tutorial-role">{{ guide.label }}</span><span aria-live="polite">ขั้นตอน {{ tutorial.stepIndex + 1 }} จาก {{ guide.steps.length }}</span></div>
          <ol class="tutorial-progress" aria-label="ขั้นตอนในคู่มือ">
            <li v-for="(item, index) in guide.steps" :key="item.title"><button type="button" :aria-label="`ขั้นตอน ${index + 1}: ${item.title}`" :aria-current="index === tutorial.stepIndex ? 'step' : undefined" :class="{ current: index === tutorial.stepIndex, visited: index < tutorial.stepIndex }" @click="goToStep(index)">{{ index + 1 }}</button></li>
          </ol>
          <article class="tutorial-card">
            <h2 ref="heading" tabindex="-1">{{ step.title }}</h2>
            <p>{{ step.description }}</p>
            <ol class="tutorial-points"><li v-for="(point, index) in step.points" :key="point"><span aria-hidden="true">{{ index + 1 }}</span><p>{{ point }}</p></li></ol>
            <p class="tutorial-tip"><strong>รู้ไว้ก่อนเริ่ม</strong>{{ step.tip }}</p>
          </article>
          <p class="tutorial-reopen">เปิดดูคู่มือนี้ได้เสมอจากเมนูด้านข้าง เหนือปุ่มออกจากระบบ</p>
        </div>
        <footer class="tutorial-footer">
          <div class="tutorial-controls"><button type="button" class="tutorial-secondary" :disabled="tutorial.stepIndex === 0" @click="goToStep(tutorial.stepIndex - 1)">ย้อนกลับ</button><button v-if="!lastStep" type="button" class="tutorial-primary" @click="goToStep(tutorial.stepIndex + 1)">ถัดไป <span aria-hidden="true">→</span></button><button v-else type="button" class="tutorial-primary" @click="begin(guide.actions[0].path)">{{ guide.actions[0].label }}</button></div>
          <div class="tutorial-exits"><button type="button" class="tutorial-skip" @click="tutorial.dismiss()">{{ lastStep ? 'ปิดคู่มือและอยู่หน้านี้' : 'ข้ามก่อน เริ่มใช้งานเลย' }}</button><button v-if="lastStep" type="button" class="tutorial-alternative" @click="begin(guide.actions[1].path)">{{ guide.actions[1].label }}</button></div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.tutorial-backdrop { position:fixed; inset:0; z-index:100; display:grid; place-items:center; padding:24px; background:rgb(16 14 4 / 48%); color:var(--jd-ink); font-family:"Noto Sans Thai",system-ui,sans-serif; }
.tutorial-panel { display:flex; flex-direction:column; width:min(100%,600px); max-height:calc(100dvh - 48px); background:var(--jd-surface); border:1px solid var(--jd-line); border-radius:24px; box-shadow:0 20px 70px rgb(16 14 4 / 20%); overflow:hidden; }
.tutorial-panel:focus { outline:none; }
.tutorial-header { display:flex; align-items:center; gap:12px; padding:20px 24px; border-bottom:1px solid var(--jd-line); }
.tutorial-header :deep(svg) { flex-shrink:0; }
.tutorial-eyebrow { margin:0 0 2px; color:var(--jd-muted); font-size:.8125rem; }
.tutorial-header h1 { margin:0; font-size:1.25rem; line-height:1.5; }
.tutorial-close { display:grid; place-items:center; flex-shrink:0; width:44px; min-height:44px; margin-left:auto; border:0; border-radius:12px; color:var(--jd-ink); background:var(--jd-subtle); font:inherit; font-size:1.5rem; cursor:pointer; }
.tutorial-content { min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:20px 24px 12px; }
.tutorial-intro { margin:0 0 16px; color:var(--jd-muted); font-size:.9375rem; line-height:1.7; }
.tutorial-meta { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; color:var(--jd-muted); font-size:.875rem; }
.tutorial-role { padding:5px 12px; border-radius:100px; background:var(--jd-accent-soft); color:var(--jd-ink); font-weight:700; }
.tutorial-progress { display:flex; justify-content:space-between; gap:8px; margin:12px 0 18px; padding:0; list-style:none; }
.tutorial-progress li { flex:1; }
.tutorial-progress button { width:100%; min-height:44px; border:1px solid var(--jd-input-border); border-radius:12px; background:var(--jd-surface); color:var(--jd-muted); font:inherit; font-weight:600; cursor:pointer; }
.tutorial-progress button.current { background:var(--jd-brand); border-color:var(--jd-brand); color:white; }
.tutorial-progress button.visited { background:var(--jd-peach-soft); border-color:var(--jd-brand); color:var(--jd-brand); }
.tutorial-card { padding:20px; border:1px solid var(--jd-line); border-radius:18px; background:var(--jd-canvas); }
.tutorial-card h2 { margin:0 0 10px; font-size:1.3125rem; line-height:1.6; }
.tutorial-card > p { margin:0; line-height:1.8; font-size:.9375rem; }
.tutorial-points { display:grid; gap:12px; padding:0; margin:20px 0; list-style:none; }
.tutorial-points li { display:flex; align-items:flex-start; gap:10px; }
.tutorial-points span { display:grid; place-items:center; flex-shrink:0; width:28px; height:28px; border-radius:9px; background:var(--jd-accent); color:var(--jd-ink); font-size:.875rem; font-weight:700; }
.tutorial-points p { margin:0; line-height:1.8; font-size:.9375rem; }
.tutorial-card .tutorial-tip { display:grid; gap:4px; padding:12px; border-radius:12px; background:var(--jd-peach-soft); color:var(--jd-ink); font-size:.875rem; }
.tutorial-reopen { margin:14px 0 0; color:var(--jd-muted); font-size:.8125rem; line-height:1.8; }
.tutorial-footer { padding:16px 24px; border-top:1px solid var(--jd-line); }
.tutorial-controls { display:flex; gap:12px; }
.tutorial-controls button { min-height:48px; padding:10px 16px; border-radius:12px; font:inherit; font-size:.9375rem; font-weight:700; cursor:pointer; }
.tutorial-secondary { border:1px solid var(--jd-input-border); background:var(--jd-surface); color:var(--jd-ink); }
.tutorial-secondary:disabled { color:var(--jd-muted); border-color:var(--jd-line); cursor:default; }
.tutorial-primary { flex:1; border:1px solid var(--jd-brand); background:var(--jd-brand); color:white; }
.tutorial-primary:hover { background:var(--jd-brand-hover); }
.tutorial-exits { display:flex; flex-wrap:wrap; justify-content:center; gap:0 16px; margin-top:4px; }
.tutorial-exits button { min-height:44px; padding:8px 2px; background:transparent; border:0; font:inherit; font-size:.875rem; text-decoration:underline; text-underline-offset:4px; cursor:pointer; }
.tutorial-skip { color:var(--jd-muted); }
.tutorial-alternative { color:var(--jd-brand); }
.tutorial-panel :is(button,[tabindex]):focus-visible { outline:3px solid var(--jd-brand); outline-offset:3px; }
@media(max-width:600px) { .tutorial-backdrop { padding:12px; } .tutorial-panel { max-height:calc(100dvh - 24px); border-radius:20px; } .tutorial-header { padding:14px 16px; gap:10px; } .tutorial-content { padding:16px 16px 12px; } .tutorial-card { padding:16px; } .tutorial-card h2 { font-size:1.1875rem; } .tutorial-footer { padding:12px 16px max(12px,env(safe-area-inset-bottom)); } }
</style>
