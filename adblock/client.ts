import { z } from 'zod'
import { dnsConfig } from '@openwrt-home/sdk'
export const dnsState = z.strictObject({
  installed: z.boolean(),
  backup: z.boolean(),
  reason: z.string().optional(),
  outcome: z.enum(['committed', 'reverted']).optional(),
  config: dnsConfig,
  defaults: z.array(z.string().max(253)),
  lists: z
    .array(
      z.strictObject({
        id: z.enum(['mobile', 'russian', 'shadow']),
        version: z.string(),
        count: z.int().positive(),
      }),
    )
    .optional(),
  checked: z.int().nonnegative().optional(),
  issue: z.string().optional(),
  count: z.int().nonnegative(),
  free: z.int().nonnegative(),
})
export type DNSState = z.infer<typeof dnsState>

export function parseDomains(text: string, limit = Infinity) {
  const result = new Set<string>()
  let bytes = 0
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim().replace(/\.$/, '')
    if (!raw || raw.startsWith('#')) continue
    if (/[\s\\/:@?#%]/u.test(raw) || raw.length > 253) throw new Error('domain')
    const domain = /^[a-zA-Z0-9.-]+$/.test(raw) ? raw.toLowerCase() : new URL('https://' + raw).hostname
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
    if (!result.has(domain)) bytes += domain.length + 3
    if (bytes > 524288) throw new Error('domain')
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
  network:
    'Роутер не смог скачать базы. Проверь интернет, время и сертификаты HTTPS. Действуют прежние правила.',
  invalid:
    'Источник не прошёл проверку формата, размера или состава доменов. Прежние правила сохранены.',
  vpn: 'Старая служба VPN не поддерживает большие списки. Обнови её настройки в приложении и повтори попытку.',
  verify: 'Роутер не подтвердил новые правила. Проверь состояние DNS.',
  noConfig: 'Не удалось прочитать текущие настройки. Проверь состояние службы.',
  backupStorage:
    'Изменение отменено. Не удалось сохранить зашифрованную копию на Mac. Проверь Secure Enclave и свободное место.',
  conflict: 'Обнаружены сторонние сетевые настройки или изменённый файл. Применение остановлено.',
  space: 'Недостаточно места в overlay, /tmp или свободной памяти. Проверь ресурсы в настройках.',
  pending: 'На роутере идёт пробное применение. Через 40 секунд проверь состояние ещё раз.',
  unsupportedDNS:
    'Нужен один штатный dnsmasq с каталогом по умолчанию, правами root, рабочими LAN, WAN и DNS, а также поддержкой отложенного отката.',
  domain:
    'Проверь домены. Подходят полные имена без ссылок, адресов IP и локальных зон. Локальные списки должны помещаться в 512 КиБ с учётом разделителей.',
  uncertain:
    'Связь прервалась или проверка не прошла. Не повторяй запись. Через 40 секунд проверь фактическое состояние роутера.',
  denied: 'Модуль «Фильтр рекламы» не получил разрешение на изменение DNS.',
  stale: 'Состояние изменилось после проверки. Обнови данные и сверь план.',
  unchanged: 'Этот набор правил уже действует.',
  cancelled: '',
}
