<script setup lang="ts">
import defaults from './domains.json'
import { computed, onMounted, ref, shallowRef } from 'vue'
import { FileUp, Plus, RefreshCw, ShieldBan, Trash2 } from '@lucide/vue'
import UButton from '@nuxt/ui/components/Button.vue'
import { type DNSHost, type DNSIntent, type DNSConfig } from '@openwrt-home/sdk'
import { canApply, dnsState, errors, parseDomains, type DNSState } from './client'
const props = defineProps<{ host: DNSHost; busy: boolean; offline: boolean }>()
const state = shallowRef<DNSState>()
const draft = ref<DNSConfig>({ auto: true, personal: [], feed: [] })
const supportsSources = ref(false)
const options = [
  { id: 'mobile', title: 'AdGuard · Мобильная реклама' },
  { id: 'russian', title: 'AdGuard · Русскоязычные сайты' },
  { id: 'shadow', title: 'ShadowWhisperer · Ads' },
] as const
const domain = ref('')
const problem = ref('')
const message = ref('')
const uncertain = ref(false)
const sending = ref('')
const file = ref<HTMLInputElement>()
const editable = computed(
  () => !sending.value && canApply(state.value, uncertain.value) && !props.offline && !props.busy,
)
const changed = computed(
  () => !state.value?.installed || JSON.stringify(state.value.config) !== JSON.stringify(draft.value),
)
const count = computed(
  () => new Set([...draft.value.personal, ...(draft.value.auto ? draft.value.feed : [])]).size,
)
const activeSources = computed(
  () => draft.value.auto && options.some(({ id }) => draft.value.sources?.[id]),
)
function listInfo(id: string) {
  const item = state.value?.lists?.find((list) => list.id === id)
  return item ? 'v' + item.version + ' · доменов ' + item.count : 'Загрузка при включении'
}
function checkedAt(seconds: number) {
  const d = new Date(seconds * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    pad(d.getDate()) +
    '.' +
    pad(d.getMonth() + 1) +
    '.' +
    d.getFullYear() +
    ' в ' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}
function report(code: string) {
  problem.value = errors[code] ?? 'Не удалось проверить DNS. Прочитай состояние заново.'
  if (code === 'uncertain' || code === 'pending' || code === 'stale') uncertain.value = true
}
async function request(intent: DNSIntent) {
  if (sending.value || (intent.action !== 'status' && !editable.value)) return
  sending.value = intent.action
  message.value = ''
  problem.value = ''
  try {
    const result = await props.host(intent)
    if (result.error) {
      report(result.error)
      return
    }
    const parsed = dnsState.safeParse(result.dns)
    if (!parsed.success) {
      report('uncertain')
      return
    }
    supportsSources.value = !!result.supportsSources
    state.value = parsed.data
    uncertain.value = false
    if (parsed.data.reason) {
      report(parsed.data.reason)
      return
    }
    draft.value = structuredClone(parsed.data.config)
    if (supportsSources.value && !draft.value.sources) {
      // Existing installations keep their current blocking policy until opted in.
      const on = !parsed.data.installed
      draft.value.sources = { mobile: on, russian: on, shadow: on, daily: true }
      if (parsed.data.installed) parsed.data.config.sources = { ...draft.value.sources }
    }
    if (!parsed.data.installed) draft.value.feed = [...defaults]
    domain.value = ''
    if (intent.action !== 'status')
      message.value =
        intent.action === 'remove'
          ? 'Правила и автозапуск удалены.'
          : intent.action === 'refresh'
            ? 'Проверка завершена. На роутере действуют актуальные базы.'
            : 'Роутер подтвердил работу DNS. Правила сохранены.'
    else if (state.value.outcome === 'reverted')
      message.value = 'Роутер автоматически вернул прежние правила.'
  } finally {
    sending.value = ''
  }
}
function add() {
  try {
    const [name] = parseDomains(domain.value, 1)
    if (draft.value.personal.includes(name)) {
      problem.value = 'Домен уже в списке.'
      return
    }
    draft.value.personal = [...draft.value.personal, name].sort()
    domain.value = ''
    problem.value = ''
  } catch {
    report('domain')
  }
}
async function loadFeed() {
  const input = file.value
  const selected = input?.files?.[0]
  if (!input || !selected) return
  input.value = ''
  try {
    if (selected.size > 524288) throw new Error()
    const feed = parseDomains(await selected.text())
    draft.value.feed = feed
    problem.value = ''
    message.value = 'Список проверен. До применения действуют прежние правила.'
  } catch {
    report('domain')
  }
}
function apply() {
  const { auto, personal, feed, sources } = draft.value
  if ([...personal, ...feed].reduce((n, s) => n + s.length + 3, 0) > 524288) return report('domain')
  return request({
    action: 'apply',
    config: {
      auto,
      personal: [...personal],
      feed: [...feed],
      ...(sources ? { sources: { ...sources } } : {}),
    },
  })
}
onMounted(() => request({ action: 'status' }))
</script>
<template>
  <div class="space-y-5">
    <section class="hero flex flex-wrap items-center justify-between gap-5">
      <div>
        <h2 class="flex items-center gap-2 text-xl text-white">
          <ShieldBan :size="22" />Фильтр рекламы
        </h2>
        <p class="mt-2 text-sm text-white/85">
          {{
            sending === 'status'
              ? 'Проверяем DNS…'
              : !state || state.reason || uncertain
                ? 'Состояние требует проверки'
                : state.installed
                  ? 'На роутере действует правил · ' + state.count
                  : 'Фильтр на роутере не установлен'
          }}
        </p>
      </div>
      <UButton
        color="neutral"
        class="rounded-xl bg-white/15 text-white ring-1 ring-white/20 hover:bg-white/25"
        :disabled="busy || offline"
        @click="request({ action: 'status' })"
        ><RefreshCw :size="16" />Проверить состояние</UButton
      >
    </section>
    <div
      v-if="problem"
      role="alert"
      class="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"
    >
      {{ problem }}
    </div>
    <p
      v-else-if="message"
      role="status"
      class="rounded-xl bg-upload/10 p-4 text-sm font-bold text-upload"
    >
      {{ message }}
    </p>
    <div
      v-if="state && !state.reason"
      class="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,1fr)]"
    >
      <div class="space-y-5">
        <section class="panel space-y-4">
          <div class="flex items-center justify-between gap-4">
            <h2 class="headline">Фильтр рекламы</h2>
            <button
              type="button"
              class="inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-50"
              :class="draft.auto ? 'bg-upload' : 'bg-muted ring-1 ring-default'"
              role="switch"
              aria-label="Фильтр рекламы"
              :aria-checked="draft.auto"
              :disabled="!editable"
              @click="draft.auto = !draft.auto"
            >
              <span
                class="size-5 rounded-full bg-white shadow-sm transition-transform"
                :class="{ 'translate-x-5': draft.auto }"
              />
            </button>
          </div>
          <p class="sub leading-5">
            Действует для всех клиентов штатного DNS. Приложения с собственным DNS могут обходить фильтр.
            Рекламу на основном домене сайта он не отличает от содержимого.
          </p>
          <details>
            <summary class="cursor-pointer text-sm font-bold">
              Локальная база · {{ draft.feed.length }}
            </summary>
            <div
              class="mt-3 max-h-40 overflow-auto rounded-xl bg-muted p-3 text-xs break-all whitespace-pre-line"
            >
              {{ draft.feed.join('\n') }}
            </div>
          </details>
          <div class="flex flex-wrap gap-2">
            <input ref="file" type="file" hidden accept=".txt,text/plain" @change="loadFeed" />
            <UButton variant="soft" :disabled="!editable" @click="file?.click()"
              ><FileUp :size="16" />Обновить из файла</UButton
            >
            <UButton
              variant="outline"
              color="neutral"
              :disabled="!editable"
              @click="draft.feed = [...defaults]"
              >Встроенная база</UButton
            >
          </div>
          <p class="sub">Один домен в строке. Импорт заменяет только локальную базу.</p>
        </section>
        <section v-if="draft.sources && supportsSources" class="panel space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="headline">Базы фильтрации</h2>
            <UButton
              variant="soft"
              :loading="sending === 'refresh'"
              :disabled="!editable || changed || !activeSources"
              @click="request({ action: 'refresh' })"
            >
              <RefreshCw :size="16" />Обновить сейчас
            </UButton>
          </div>
          <div
            v-for="item in options"
            :key="item.id"
            class="flex items-center justify-between gap-4 border-b border-default pb-4"
          >
            <div>
              <p class="text-sm font-bold">{{ item.title }}</p>
              <p class="sub mt-1">{{ listInfo(item.id) }}</p>
            </div>
            <button
              type="button"
              class="inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-50"
              :class="draft.sources[item.id] ? 'bg-upload' : 'bg-muted ring-1 ring-default'"
              role="switch"
              :aria-label="item.title"
              :aria-checked="draft.sources[item.id]"
              :disabled="!editable || !draft.auto"
              @click="draft.sources[item.id] = !draft.sources[item.id]"
            >
              <span
                class="size-5 rounded-full bg-white shadow-sm transition-transform"
                :class="{ 'translate-x-5': draft.sources[item.id] }"
              />
            </button>
          </div>
          <div class="flex items-center justify-between gap-4">
            <p class="text-sm font-bold">Проверять раз в сутки</p>
            <button
              type="button"
              role="switch"
              aria-label="Проверять раз в сутки"
              :aria-checked="draft.sources.daily"
              :disabled="!editable || !activeSources"
              @click="draft.sources.daily = !draft.sources.daily"
              class="inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-50"
              :class="draft.sources.daily ? 'bg-upload' : 'bg-muted ring-1 ring-default'"
            >
              <span
                class="size-5 rounded-full bg-white shadow-sm transition-transform"
                :class="{ 'translate-x-5': draft.sources.daily }"
              />
            </button>
          </div>
          <p v-if="state.checked" class="sub">Последняя проверка · {{ checkedAt(state.checked) }}</p>
          <p v-if="state.issue" role="alert" class="text-sm text-warning">{{ errors[state.issue] }}</p>
          <p class="sub leading-5">
            {{
              !draft.auto
                ? 'Фильтр выключен. Действует только личный список.'
                : 'Роутер загружает доменные правила по HTTPS и исключает повторы. Для обновлений компьютер не нужен.'
            }}
          </p>
        </section>
        <p v-else class="panel sub">
          Обнови приложение OWHome для подключения баз AdGuard и ShadowWhisperer.
        </p>
        <section class="panel">
          <h2 class="headline">Личный чёрный список</h2>
          <p class="sub my-3 leading-5">
            Домены и их поддомены останутся заблокированными при выключенном фильтре рекламы.
          </p>
          <form class="flex gap-2" @submit.prevent="add">
            <input
              v-model="domain"
              class="control"
              required
              placeholder="example.org"
              aria-label="Домен для блокировки"
              maxlength="253"
              :disabled="!editable"
              spellcheck="false"
              autocomplete="off"
            />
            <UButton type="submit" class="whitespace-nowrap" :disabled="!editable"
              ><Plus :size="16" />Добавить</UButton
            >
          </form>
          <ul class="mt-3 max-h-80 divide-y divide-default overflow-auto">
            <li
              v-for="(item, i) in draft.personal"
              :key="item"
              class="flex items-center justify-between gap-3 py-1 text-sm font-semibold break-all"
            >
              {{ item }}
              <button
                class="icon-button"
                :aria-label="'Убрать ' + item"
                :disabled="!editable"
                @click="draft.personal.splice(i, 1)"
              >
                <Trash2 :size="16" />
              </button>
            </li>
          </ul>
        </section>
      </div>
      <section class="panel space-y-4">
        <h2 class="headline">Изменения на роутере</h2>
        <p class="text-sm font-bold">
          Локальных правил · {{ count }}{{ activeSources ? ' плюс выбранные базы' : '' }}
        </p>
        <p class="sub leading-5">
          На короткое время прервутся DNS и DHCP. При потере связи пробные изменения отменятся через 40
          секунд. Расширение продолжит работать без компьютера.
        </p>
        <UButton
          class="w-full justify-center rounded-xl py-3 font-bold"
          :disabled="!editable || !changed"
          :loading="sending === 'apply'"
          @click="apply"
          >Проверить план</UButton
        >
        <p v-if="sending && sending !== 'status'" class="sub" role="status">
          Проверяем конфигурацию и подтверждение роутера…
        </p>
        <div v-if="state.installed" class="space-y-3 border-t border-default pt-4">
          <p class="sub">
            {{
              state.backup
                ? 'Доступна копия предыдущих правил.'
                : 'Чтобы вернуть исходное состояние, удали правила.'
            }}
          </p>
          <UButton
            v-if="state.backup"
            color="neutral"
            variant="outline"
            block
            :disabled="!editable"
            @click="request({ action: 'restore' })"
            >Восстановить предыдущие</UButton
          >
          <UButton
            color="error"
            variant="soft"
            block
            :disabled="!editable"
            @click="request({ action: 'remove' })"
            >Удалить правила с роутера</UButton
          >
        </div>
      </section>
    </div>
  </div>
</template>
