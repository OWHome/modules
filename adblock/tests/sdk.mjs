// Reuse the same pinned dependencies as the panel compiler.
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = pathToFileURL(resolve(process.env.OWH_HOME || '../../openwrt-home', 'package.json')).href
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@openwrt-home/sdk' || specifier === 'zod') {
      return next(specifier, { ...context, parentURL: root })
    }
    return next(specifier, context)
  },
})
