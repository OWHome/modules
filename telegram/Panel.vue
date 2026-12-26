<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { z } from 'zod'
import {
  Send,
  Cable,
  Globe,
  Search,
  TriangleAlert,
  CircleCheck,
  CirclePause,
  Cpu,
  Thermometer,
  MemoryStick,
  Power,
  MonitorSmartphone,
  ChartColumn,
  CalendarClock,
  Hourglass,
} from '@lucide/vue'
import UButton from '@nuxt/ui/components/Button.vue'
import {
  telegramOptions,
  type TelegramHost,
  type TelegramIntent,
  type TelegramTopic,
} from '@openwrt-home/sdk'
const props = defineProps<{
  host: TelegramHost
  busy: boolean
  serviceName?: string
}>()
const schema = z
  .strictObject({
    installed: z.boolean(),
    running: z.boolean(),
    options: telegramOptions,
    pending: z.int().min(0).max(24),
    failed: z.boolean(),
    reason: z.string().optional(),
  })
  .refine((s) => !s.running || s.installed)
const events = {
  pppoe: [Cable, 'Соединение WAN', 'Обрыв и восстановление'],
  wan: [Globe, 'Доступ в интернет', 'Сбой и восстановление'],
  dns: [Search, 'Проверка DNS', 'Сбой и восстановление'],
  servicedown: [TriangleAlert, 'Сбой службы', 'Сервер недоступен'],
  serviceup: [CircleCheck, 'Служба работает', 'Запуск или восстановление'],
  serviceoff: [CirclePause, 'Служба выключена', 'Остановка вручную'],
  cpu: [Cpu, 'Загрузка CPU', 'От 90% в течение 5 минут'],
  temp: [Thermometer, 'Нагрев роутера', 'От 85 °C в течение 3 минут'],
  ram: [MemoryStick, 'Нехватка ОЗУ', 'Менее 20 МиБ в течение 3 минут'],
  boot: [Power, 'Запуск мониторинга', 'После старта службы'],
  device: [MonitorSmartphone, 'Новое устройство', 'При первом обнаружении'],
  traffic: [ChartColumn, 'Трафик за месяц', 'При достижении порога WAN'],
  soon: [CalendarClock, 'Подписка скоро истечёт', 'За три дня до окончания'],
  expired: [Hourglass, 'Подписка закончилась', 'В день окончания'],
} satisfies Record<TelegramTopic, [typeof Send, string, string]>
const groups = computed(() => {
  const list: { name: string; items: TelegramTopic[] }[] = [
    { name: 'Подключение', items: ['pppoe', 'wan', 'dns'] },
  ]
  if (props.serviceName || saved.value?.options.topics.some((id) => id.startsWith('service'))) {
    list.push({
      name: props.serviceName || 'Служба',
      items: ['servicedown', 'serviceup', 'serviceoff'],
    })
  }
  list.push(
    { name: 'Роутер', items: ['cpu', 'temp', 'ram', 'boot'] },
    {
      name: 'Устройства и подписка',
      items: ['device', 'traffic', 'soon', 'expired'],
    },
  )
  return list
})
const available = computed(() => groups.value.flatMap((g) => g.items))
function selectAll(event: Event) {
  const select = event.target as HTMLSelectElement
  if (select.value === 'all') topics.value = [...available.value]
  if (select.value === 'none') topics.value = []
}
const problems: Record<string, string> = {
  unsupportedTelegram: 'Нужны OpenWrt 25.12.7 на ARM64, root, procd и корневые сертификаты.',
  notifierOwner: 'Не удалось подтвердить владельца службы. Изменения заблокированы.',
  notifierStartup: 'Запуск службы изменён вне приложения. Проверь файлы автозагрузки.',
  notifierVersion:
    'Версия службы на роутере отличается от программы в этой сборке. Используй установившую её сборку для удаления.',
  notifierFile: 'Изменены файлы или права на настройки службы. Операция заблокирована.',
  conflict: 'Обнаружена чужая или изменённая служба. Файлы не заменены.',
  space: 'Нужно 48 МиБ доступной ОЗУ и по 12 МиБ на overlay и в /tmp.',
  telegram:
    'Нет подтверждения от Telegram. Проверь токен, часы роутера и прямой доступ к api.telegram.org.',
  webhook: 'У бота есть активный webhook. Используй отдельного бота.',
  unpaired:
    'Код не найден, устарел или токен не подходит. Создай новый код и отправь его в личный чат отдельному боту.',
  limited: 'Ограничение частоты. Подожди минимум минуту. Telegram может запросить более долгую паузу.',
  topics: 'Проверь категории, дату и порог трафика.',
  stale: 'Состояние изменилось. Снова проверь привязку.',
  offline: 'Соединение прервано. Проверь доступ к роутеру.',
  uncertain:
    'Нет подтверждения. Сначала проверь состояние. Не отправляй тест повторно, пока не проверишь чат.',
  agent: 'Компонент не прошёл проверку. Переустанови приложение из проверенной сборки.',
  upload: 'Не удалось передать и проверить программу на роутере.',
  storage: 'Не удалось сохранить настройки или запустить службу. Проверь свободное место и права.',
  busy: 'Дождись завершения другого действия.',
  denied: 'Проверь, что Telegram установлен и включён.',
}
const saved = ref<z.infer<typeof schema>>()
const topics = ref<TelegramTopic[]>([])
const traffic = ref<number | string>('')
const date = ref('')
const dated = computed(() => topics.value.includes('soon') || topics.value.includes('expired'))
const prefs = computed(() =>
  telegramOptions.safeParse({
    topics: topics.value,
    trafficGB: topics.value.includes('traffic') ? traffic.value : 0,
    expires: dated.value ? Math.floor(new Date(date.value + 'T00:00:00').getTime() / 1000) : 0,
  }),
)
const message = ref('')
const issue = ref('')
const waiting = ref(false)
const locked = computed(() => props.busy || waiting.value)
function localDate(seconds: number) {
  if (!seconds) return ''
  const day = new Date(seconds * 1000)
  return [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0'),
  ].join('-')
}
async function request(intent: TelegramIntent) {
  if (locked.value) return
  waiting.value = true
  message.value = issue.value = ''
  try {
    const result = await props.host(intent)
    if (result.error === 'cancelled') return
    const parsed = schema.safeParse(result.telegram)
    if (result.error || !parsed.success || parsed.data.reason) {
      const reason = result.error || (parsed.success && parsed.data.reason) || ''
      if (!['limited', 'topics', 'unpaired', 'webhook', 'telegram'].includes(reason))
        saved.value = undefined
      issue.value = problems[reason] ?? 'Не удалось проверить службу. Проверь связь и её состояние.'
      return
    }
    saved.value = parsed.data
    if (intent.action !== 'test' && intent.action !== 'restart') {
      const opts = parsed.data.options
      topics.value = [...opts.topics]
      traffic.value = opts.trafficGB || ''
      date.value = localDate(opts.expires)
    }
    switch (intent.action) {
      case 'pair':
        message.value = 'Бот привязан. Выбери события и сохрани настройки.'
        break
      case 'test':
        message.value = 'Telegram подтвердил приём тестового сообщения.'
        break
      case 'apply':
        message.value = 'Настройки сохранены. Служба применит их при следующей проверке.'
        break
      case 'remove':
        message.value = 'Привязка и служба удалены с роутера.'
        break
    }
  } finally {
    waiting.value = false
  }
}
function save() {
  const validated = prefs.value
  if (validated.success) void request({ action: 'apply', options: validated.data })
}
onMounted(() => request({ action: 'status' }))
</script>
<template>
  <div class="space-y-4">
    <section class="panel space-y-3">
      <div class="flex flex-wrap items-center gap-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-full bg-brand/10 text-brand"
          ><Send :size="19"
        /></span>
        <div class="min-w-0 flex-1 basis-44">
          <h2 class="headline">
            {{
              !saved
                ? 'Telegram'
                : !saved.installed
                  ? 'Привяжи Telegram-бота'
                  : saved.running
                    ? 'Бот подключён'
                    : 'Служба остановлена'
            }}
          </h2>
          <p class="sub mt-1">Сообщения отправляет роутер. Mac можно выключить.</p>
        </div>
        <UButton
          v-if="saved?.installed"
          variant="soft"
          color="neutral"
          :disabled="locked || !saved.running"
          @click="request({ action: 'test' })"
          ><Send :size="15" />Отправить тест</UButton
        >
        <UButton
          v-else
          variant="soft"
          color="neutral"
          :disabled="locked"
          @click="request({ action: 'status' })"
          >Проверить привязку</UButton
        >
      </div>
      <p v-if="waiting" class="sub" role="status">Ожидаем ответ…</p>
      <p v-if="issue" class="text-sm text-warning" role="alert">{{ issue }}</p>
      <p v-if="message" class="text-sm text-success" role="status">
        {{ message }}
      </p>
      <p v-if="saved?.failed" class="text-sm text-warning">
        Последняя доставка не подтверждена. В очереди · {{ saved.pending }}
      </p>
      <template v-if="saved && !saved.installed">
        <ol class="sub list-decimal space-y-2 pl-4">
          <li>Открой @BotFather в Telegram, отправь /newbot и создай отдельного бота.</li>
          <li>Нажми «Привязать бота» и отправь одноразовую команду в личный чат с новым ботом.</li>
          <li>Введи токен от @BotFather в окне привязки и подтверди установку службы.</li>
        </ol>
        <UButton :disabled="locked" @click="request({ action: 'pair' })">Привязать бота</UButton>
      </template>
    </section>
    <template v-if="saved?.installed">
      <fieldset class="space-y-3 min-w-0" :disabled="locked">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="headline">
            Какие уведомления получать
            <span class="sub ml-1">{{ topics.length }} из {{ available.length }}</span>
          </h2>
          <select
            class="control w-auto text-sm"
            value=""
            aria-label="Выбрать сразу"
            :key="topics.join(',')"
            @change="selectAll"
          >
            <option value="" disabled>Выбрать сразу</option>
            <option value="all">Включить все</option>
            <option value="none">Выключить все</option>
          </select>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <section v-for="group in groups" :key="group.name" class="panel">
            <h2 class="headline mb-3">{{ group.name }}</h2>
            <label
              v-for="id in group.items"
              :key="id"
              class="flex cursor-pointer items-center gap-3 border-t border-default py-2.5"
            >
              <component :is="events[id][0]" class="shrink-0 text-brand" :size="18" />
              <span class="min-w-0 flex-1">
                <strong class="block text-sm">{{ events[id][1] }}</strong>
                <span class="sub block text-xs">{{ events[id][2] }}</span>
              </span>
              <input
                v-model="topics"
                type="checkbox"
                role="switch"
                class="panel-switch"
                :aria-label="events[id][1]"
                :value="id"
              />
            </label>
          </section>
        </div>
        <div v-if="topics.includes('traffic') || dated" class="panel grid gap-3 sm:grid-cols-2">
          <label v-if="topics.includes('traffic')" class="sub"
            >Порог WAN за месяц, ГБ
            <input
              v-model.number="traffic"
              type="number"
              min="1"
              max="100000"
              required
              class="control mt-1"
            />
            Включи учёт в разделе «Трафик».
          </label>
          <label v-if="dated" class="sub"
            >Дата окончания подписки
            <input
              v-model="date"
              type="date"
              min="2024-01-01"
              max="2099-12-31"
              required
              class="control mt-1"
            />
          </label>
        </div>
        <p v-if="topics.includes('wan') || topics.includes('dns')" class="sub">
          Раз в 30 секунд роутер проверит 1.1.1.1. Для DNS также используется example.com.
        </p>
        <p v-if="!prefs.success" role="alert" class="sub text-warning">
          Проверь порог трафика и дату для выбранных событий.
        </p>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="sub">
            Не чаще одного сообщения в минуту. При скрытии данных уведомления продолжат приходить.
          </p>
          <UButton :disabled="locked || !prefs.success" @click="save">Сохранить события</UButton>
        </div>
      </fieldset>
      <div class="flex flex-wrap gap-2 border-t border-default pt-4">
        <UButton
          variant="ghost"
          color="neutral"
          :disabled="locked"
          @click="request({ action: 'status' })"
          >Проверить привязку</UButton
        >
        <UButton
          variant="ghost"
          color="neutral"
          :disabled="locked"
          @click="request({ action: 'restart' })"
          >Перезапустить</UButton
        >
        <UButton color="error" variant="ghost" :disabled="locked" @click="request({ action: 'remove' })"
          >Удалить службу</UButton
        >
      </div>
    </template>
  </div>
</template>
