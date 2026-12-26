<script setup lang="ts">
import { computed, ref } from 'vue'
import { z } from 'zod'
import { Gauge } from '@lucide/vue'
import UButton from '@nuxt/ui/components/Button.vue'
import { sqmRates, type SQMHost, type SQMIntent } from '@openwrt-home/sdk'
const props = defineProps<{ host: SQMHost; busy: boolean }>()
const schema = z
  .strictObject({
    ready: z.boolean(),
    active: z.boolean(),
    installed: z.boolean(),
    wan: z.string().max(15),
    down: z.int().min(0).max(1000),
    up: z.int().min(0).max(1000),
    overhead: z.int().min(0).max(128),
    reason: z.string().optional(),
  })
  .refine(
    (s) =>
      !!s.reason ||
      (!!s.wan && (!s.active || s.installed) && (!s.installed || (s.ready && s.up >= 5 && s.down >= 5))),
  )
const errors: Record<string, string> = {
  unsupportedSQM: 'Нужны OpenWrt 25.12.7, apk, root, рабочие WAN, LAN и DNS.',
  conflict:
    'Обнаружена чужая очередь, служба SQM, нестандартные компоненты или изменённые файлы. Настройка остановлена.',
  feed: 'Не удалось подтвердить штатные источники OpenWrt и подпись индексов. Проверь доступ к сети, дату и версию прошивки.',
  offload: 'Для этой настройки требуется выключенное ускорение потоков. Приложение его не меняет.',
  resources:
    'Для применения нужны от 32 МиБ доступной памяти, свободный процессор и температура ниже 85 °C при наличии датчика.',
  space: 'Нужно 3 МиБ на overlay и 6 МиБ в /tmp.',
  rates: 'Укажи скорости от 5 до 1000 Мбит/с и накладные расходы от 0 до 128 байт.',
  pending: 'Идёт пробное изменение. Проверь состояние через 35 секунд.',
  stale: 'Состояние изменилось. Проверь его снова.',
  unchanged: 'Указанные скорости уже действуют.',
  denied: 'Проверь, что SQM установлен и включён.',
  uncertain:
    'Связь или проверка прервалась. Через 35 секунд проверь состояние. Установленные системные пакеты сохранятся.',
  busy: 'Дождись завершения другого действия.',
}
const saved = ref<z.infer<typeof schema>>()
const down = ref<number | string>(''),
  up = ref<number | string>(''),
  overhead = ref<number | string>('')
const values = computed(() =>
  sqmRates.safeParse({ action: 'apply', down: down.value, up: up.value, overhead: overhead.value }),
)
const issue = ref('')
const pending = ref(false)
const locked = computed(() => props.busy || pending.value)
async function request(intent: SQMIntent) {
  if (locked.value) return
  pending.value = true
  issue.value = ''
  try {
    const result = await props.host(intent)
    if (result.error === 'cancelled') return
    const parsed = schema.safeParse(result.sqm)
    if (!parsed.success || result.error || parsed.data.reason) {
      const reason = result.error || (parsed.success && parsed.data.reason) || ''
      if (reason !== 'unchanged') saved.value = undefined
      issue.value = errors[reason] ?? 'Не удалось проверить SQM. Проверь подключение к роутеру.'
      return
    }
    const state = (saved.value = parsed.data)
    down.value = state.down || ''
    up.value = state.up || ''
    overhead.value = state.installed ? state.overhead : ''
  } finally {
    pending.value = false
  }
}
function apply() {
  const draft = values.value
  if (draft.success) void request(draft.data)
}
</script>
<template>
  <section class="panel space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="headline flex items-center gap-2"><Gauge :size="19" />Очереди CAKE</h2>
      <UButton color="neutral" variant="soft" :disabled="locked" @click="request({ action: 'status' })"
        >Проверить SQM</UButton
      >
    </div>
    <p class="sub">
      Помогает снизить задержку под нагрузкой. Ограничения действуют для всей сети, даже когда Mac
      выключен.
    </p>
    <p v-if="pending" role="status" class="sub">Ожидаем ответ роутера…</p>
    <p v-if="issue" role="alert" class="text-sm text-warning">{{ issue }}</p>
    <template v-if="saved">
      <p class="text-sm font-bold">
        {{ saved.wan }} ·
        {{ saved.active ? 'Включено' : saved.installed ? 'Очереди не запущены' : 'Выключено' }}
      </p>
      <p v-if="saved.active" class="sub">
        Приём {{ saved.down }} Мбит/с · отдача {{ saved.up }} Мбит/с · {{ saved.overhead }} байт на пакет
      </p>
      <template v-if="!saved.ready">
        <p class="sub">
          Не хватает компонентов OpenWrt. Установка сохранит системные пакеты на роутере. Скорости
          настраиваются отдельно.
        </p>
        <UButton variant="soft" :disabled="locked" @click="request({ action: 'install' })"
          >Установить компоненты</UButton
        >
      </template>
      <form v-else class="space-y-4" @submit.prevent="apply">
        <p class="sub">
          Задай скорости немного ниже устойчивых результатов измерения без нагрузки. Накладные расходы
          зависят от типа линии. Уточни их у провайдера.
        </p>
        <fieldset class="grid grid-cols-2 gap-3" :disabled="locked">
          <label class="sub"
            >Приём, Мбит/с<input
              v-model.number="down"
              type="number"
              min="5"
              max="1000"
              required
              placeholder="5–1000"
              class="control mt-1"
          /></label>
          <label class="sub"
            >Отдача, Мбит/с<input
              v-model.number="up"
              type="number"
              min="5"
              max="1000"
              required
              placeholder="5–1000"
              class="control mt-1"
          /></label>
          <label class="sub col-span-2"
            >Накладные расходы, байт на пакет<input
              v-model.number="overhead"
              type="number"
              min="0"
              max="128"
              required
              placeholder="0–128"
              class="control mt-1"
          /></label>
        </fieldset>
        <div class="flex flex-wrap gap-2">
          <UButton type="submit" class="whitespace-nowrap" :disabled="locked || !values.success"
            >Показать план</UButton
          >
          <UButton
            v-if="saved.installed"
            type="button"
            color="error"
            variant="ghost"
            :disabled="locked"
            @click="request({ action: 'remove' })"
            >Удалить SQM</UButton
          >
        </div>
      </form>
    </template>
  </section>
</template>
