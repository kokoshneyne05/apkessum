<!-- Modified for Appleseum Lab. No real credentials. -->
<script setup lang="ts">
import type { Session } from '../composables/useSession.ts'
const props = defineProps<{ session: Session }>()
function enter() {
  Object.assign(props.session.form, {email: 'alex.morgan@example.com', password: 'simulation', remember: false})
  void props.session.login()
}
</script>
<template>
  <main class="welcome">
    <section class="panel login-panel">
      <h2>Учебная сессия</h2>
      <p>Alex Morgan · Данные вымышлены. Связи с Apple нет.</p>
      <button class="wide" :disabled="session.busy" @click="enter">Войти в демо</button>
    </section>
  </main>
</template>
