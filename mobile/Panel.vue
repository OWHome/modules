<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { z } from 'zod'
import { Smartphone, QrCode, FileDown } from '@lucide/vue'
import UButton from '@nuxt/ui/components/Button.vue'
import { type MobileHost, type MobileIntent } from '@openwrt-home/sdk'

const props = defineProps<{
  host: MobileHost
  busy: boolean
  control: boolean
  serviceName?: string
}>()
const schema = z
  .strictObject({
    installed: z.boolean(),
    running: z.boolean(),
    paired: z.boolean(),
    manage: z.boolean(),
    full: z.boolean().optional(),
    ip: z.union([z.ipv4(), z.literal('')]),
    lan: z.string().max(15),
    ssh: z.int().min(0).max(65535),
    prefix: z.int().min(0).max(30),
    ca: z.string().regex(/^(?:[a-f0-9]{64})?$/),
    expires: z.int().min(0).max(4102444800),
    reason: z.string().optional(),
  })
  .refine((s) => (s.installed ? !!s.ca && !!s.ip && s.expires > 0 : !s.running && !s.paired))
const problems: Record<string, string> = {
  unsupportedMobile: 'Для панели нужны OpenWrt 25.12.7 на ARM64, права root и procd.',
  space: 'Нужно 64 МиБ доступной памяти и по 16 МиБ в overlay и /tmp.',
  lan: 'Нужен отдельный домашний мост LAN с одним частным IPv4-адресом и доступным WAN.',
  conflict:
    'Обнаружена другая служба, занят порт 28443 или отличается версия программы. Для удаления используй сборку, с которой установлена панель.',
  needsService: 'Сначала настрой службу или установи панель только для просмотра.',
  denied: 'Проверь, что нужные расширения установлены и включены.',
  upload: 'Не удалось передать и проверить программу на роутере.',
  agent: 'Программа не прошла проверку. Переустанови приложение из проверенной сборки.',
  stale: 'Состояние изменилось. Проверь панель ещё раз.',
  certificate:
    'Проверь срок действия сертификата. Экспорт доступен на том Mac, с которого установлена панель.',
  offline: 'Нет связи с роутером.',
  busy: 'Дождись завершения другого действия.',
}
const saved = ref<z.infer<typeof schema>>()
const waiting = ref(false)
const access = ref<'view' | 'service' | 'full'>('view')
const message = ref('')
const issue = ref('')
const locked = computed(() => props.busy || waiting.value)
const expired = computed(() => !!saved.value?.installed && Date.now() >= saved.value.expires * 1000)
async function request(intent: MobileIntent) {
  if (locked.value) return
  waiting.value = true
  message.value = issue.value = ''
  try {
    const reply = await props.host(intent)
    if (reply.error === 'cancelled') return
    const checked = schema.safeParse(reply.mobile)
    const reason = reply.error || (checked.success ? checked.data.reason : 'uncertain')
    if (!checked.success || reason) {
      saved.value = undefined
      issue.value =
        problems[reason || 'uncertain'] ||
        'Нет подтверждения. Сначала проверь фактическое состояние панели.'
      return
    }
    saved.value = checked.data
    if (intent.action === 'remove') {
      saved.value = undefined
      access.value = 'view'
      message.value = 'Панель удалена. Удали профиль с сертификатом на iPhone.'
    }
    if (intent.action === 'revoke') message.value = 'Код и сеанс отозваны.'
    if (intent.action === 'invite') message.value = 'После привязки нажми «Проверить панель».'
    if (intent.action === 'certificate')
      message.value = 'Сертификат сохранён. Передай его на iPhone напрямую.'
  } finally {
    waiting.value = false
  }
}
onMounted(() => request({ action: 'status' }))
</script>
<template>
  <section class="panel space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="headline flex items-center gap-2"><Smartphone :size="19" />OpenWrt Home на iPhone</h2>
      <UButton color="neutral" variant="soft" :disabled="locked" @click="request({ action: 'status' })"
        >Проверить панель</UButton
      >
    </div>
    <p class="sub">Панель работает на роутере через домашний Wi-Fi. Mac можно выключить.</p>
    <p v-if="waiting" class="sub" role="status">Ожидаем ответ…</p>
    <p v-if="issue" class="text-sm text-warning" role="alert">{{ issue }}</p>
    <p v-if="message" class="text-sm text-success" role="status">
      {{ message }}
    </p>
    <template v-if="saved">
      <template v-if="!saved.installed">
        <p class="sub">Локальный адрес · https://{{ saved.ip }}:28443</p>
        <label class="grid gap-1 text-sm">
          Доступ с телефона
          <select v-model="access" :disabled="locked" class="control">
            <option value="view">Только просмотр</option>
            <option v-if="control" value="service">Просмотр и управление · {{ serviceName }}</option>
            <option value="full">Все разделы OpenWrt Home</option>
          </select>
        </label>
        <p v-if="access === 'full'" class="sub">
          Полный доступ позволяет менять сетевые правила и защиту устройств, управлять расширениями, резервными копиями, SQM и Telegram. Привязывай свой iPhone. Настройки панели и отзыв доступа остаются в приложении Mac.
        </p>
        <p v-else-if="access === 'service'" class="sub">
          Включи службу «{{ serviceName }}». Этот режим сохраняет право снять защиту только на Mac.
        </p>
        <UButton
          :disabled="locked"
          @click="
            request({
              action: 'install',
              manage: access === 'service',
              ...(access === 'full' ? { full: true } : {}),
            })
          "
          >Установить панель</UButton
        >
      </template>
      <template v-else>
        <div class="space-y-1">
          <p class="text-sm font-bold">
            {{ saved.running ? 'Служба работает' : 'Служба остановлена' }} ·
            {{ saved.paired ? 'Телефон привязан' : 'Нет привязки' }}
          </p>
          <p class="sub">
            {{ saved.full ? 'Все разделы' : saved.manage ? 'С управлением службой' : 'Только просмотр' }}
            · https://{{ saved.ip }}:28443
          </p>
          <p class="sub">
            Сертификат сайта до
            {{ new Date(saved.expires * 1000).toLocaleDateString('ru-RU') }}
          </p>
          <p v-if="expired" class="text-sm text-warning">
            Срок действия истёк. Переустанови панель и замени сертификат на телефоне.
          </p>
          <p v-if="saved.manage && !control" class="text-sm text-warning">
            Прежние права телефона действуют. Для новой привязки установи и включи модуль службы.
          </p>
        </div>
        <div class="space-y-3 border-t border-default pt-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="headline">1. Передай сертификат через AirDrop</h2>
            <UButton
              color="neutral"
              variant="soft"
              :disabled="locked || expired"
              @click="request({ action: 'certificate' })"
            >
              <FileDown :size="16" />Сохранить сертификат
            </UButton>
          </div>
          <p class="sub leading-5">
            Сверь SHA-256. В настройках iPhone открой загруженный профиль и подтверди установку.
            Затем открой «Основные → Об этом устройстве → Доверие сертификатам» и включи доверие к
            проверенному сертификату.
          </p>
          <div class="rounded-lg bg-elevated p-3 text-xs">
            <p>SHA-256 · корневой сертификат</p>
            <p class="mt-1 select-text break-all font-mono">
              {{ saved.ca.toUpperCase().match(/../g)?.join(' ') }}
            </p>
          </div>
        </div>
        <div class="space-y-3 border-t border-default pt-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="headline">2. Добавь панель на экран «Домой»</h2>
            <UButton
              :disabled="locked || expired || !saved.running || (saved.manage && !control)"
              @click="request({ action: 'invite' })"
            >
              <QrCode :size="16" />Показать QR и код
            </UButton>
          </div>
          <p class="sub leading-5">
            Отсканируй QR-код камерой iPhone и открой адрес в Safari. Если Safari предупреждает о
            сертификате, остановись. Через меню «Поделиться» добавь панель на экран «Домой».
          </p>
        </div>
        <div class="space-y-2 border-t border-default pt-4">
          <h2 class="headline">3. Привяжи iPhone</h2>
          <p class="sub leading-5">
            Открой панель с новой иконки и введи одноразовый код с Mac. Затем нажми «Проверить панель».
          </p>
        </div>
        <div class="flex flex-wrap gap-2 border-t border-default pt-4">
          <UButton
            variant="soft"
            color="warning"
            :disabled="locked"
            @click="request({ action: 'revoke' })"
            >Отозвать доступ</UButton
          >
          <UButton
            variant="ghost"
            color="neutral"
            :disabled="locked"
            @click="request({ action: 'restart' })"
            >Перезапустить</UButton
          >
          <UButton
            variant="ghost"
            color="error"
            :disabled="locked"
            @click="request({ action: 'remove' })"
            >Удалить панель</UButton
          >
        </div>
        <p class="sub">
          Доступ на 30 дней. Отключение расширения на Mac сохраняет сеанс. Чтобы изменить права или
          адрес, переустанови панель.
        </p>
      </template>
    </template>
  </section>
</template>
