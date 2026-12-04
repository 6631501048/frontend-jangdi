<script setup>
import { watch } from "vue";
import { RouterView } from "vue-router";
import { useAuthStore } from "./stores/auth";
import { useNotificationsStore } from "./stores/notifications";
import { connectNotificationSocket, disconnectNotificationSocket } from "./services/notifications";
import GettingStartedTutorial from "./components/GettingStartedTutorial.vue";

const auth = useAuthStore();
const notifications = useNotificationsStore();
watch(() => auth.token, (token) => {
  if (!token) {
    disconnectNotificationSocket();
    notifications.clear();
    return;
  }
  notifications.refresh();
  connectNotificationSocket(token, auth.user?._id || auth.user?.id, (item) => notifications.receive(item), () => notifications.refresh());
}, { immediate: true });
</script>

<template>
  <div class="app-shell"><RouterView v-slot="{ Component, route }"><component :is="Component" :key="route.path" /></RouterView></div>
  <GettingStartedTutorial />
</template>

<style>
* { box-sizing: border-box; }
html, body, #app { min-height: 100%; }
body { margin: 0; font-family: "Noto Sans Thai", system-ui, sans-serif; }
.app-shell { width: 100%; min-height: 100vh; }
</style>

