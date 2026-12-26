import { z } from 'zod'
import { dnsConfig } from '@openwrt-home/sdk'
export const dnsState = z.strictObject({
  installed: z.boolean(),
  backup: z.boolean(),
  reason: z.string().optional(),
  outcome: z.enum(['committed', 'reverted']).optional(),
  config: dnsConfig,
  defaults: z.array(z.string().max(253)),
  count: z.int().nonnegative(),
  free: z.int().nonnegative(),
})
export type DNSState = z.infer<typeof dnsState>

export function parseDomains(text: string, limit = 4096) {
  const result = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim().replace(/\.$/, '')
    if (!raw || raw.startsWith('#')) continue
    if (/[\s\\/:@?#%]/u.test(raw) || raw.length > 253) throw new Error('domain')
    const domain = new URL('https://' + raw).hostname
    const parts = domain.split('.')
    const last = parts.at(-1)!
    if (
      parts.length < 2 ||
      domain.length > 253 ||
      last.length < 2 ||
      /^\d+$/.test(last) ||
      ['lan', 'local', 'localhost', 'arpa', 'home', 'internal', 'invalid', 'onion'].includes(last) ||
      parts.some((p) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p))
    )
      throw new Error('domain')
    result.add(domain)
    if (result.size > limit) throw new Error('domain')
  }
  if (!result.size) throw new Error('domain')
  return [...result].sort()
}
export function canApply(state: DNSState | undefined, uncertain: boolean) {
  return !!state && !state.reason && !uncertain
}
export const errors: Record<string, string> = {
  noConfig: 'Не удалось прочитать текущие настройки. Проверь состояние службы.',
  backupStorage:
    'Изменение отменено. Не удалось сохранить зашифрованную копию на Mac. Проверь Secure Enclave и свободное место.',
  conflict: 'Обнаружены сторонние сетевые настройки или изменённый файл. Применение остановлено.',
  space: 'Недостаточно места в overlay, /tmp или свободной памяти. Проверь ресурсы в настройках.',
  pending: 'На роутере идёт пробное применение. Через 40 секунд проверь состояние ещё раз.',
  unsupportedDNS:
    'Нужен один штатный dnsmasq с каталогом по умолчанию, правами root, рабочими LAN, WAN и DNS, а также поддержкой отложенного отката.',
  domain:
    'Проверь домены. Подходят полные имена без ссылок, адресов IP и локальных зон. Максимум 512 личных доменов и 4096 из базы, итоговый файл до 96 КиБ.',
  uncertain:
    'Связь прервалась или проверка не прошла. Не повторяй запись. Через 40 секунд проверь фактическое состояние роутера.',
  denied: 'Модуль «Фильтр рекламы» не получил разрешение на изменение DNS.',
  stale: 'Состояние изменилось после проверки. Обнови данные и сверь план.',
  unchanged: 'Этот набор правил уже действует.',
  cancelled: '',
}
