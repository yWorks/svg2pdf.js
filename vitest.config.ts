import { configDefaults, defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import pdfSnapshotPlugin from './test/utils/browser-command.js'
import { serveTestAssets } from './test/utils/serveTestAssets.js'

export default defineConfig({
  plugins: [serveTestAssets(), pdfSnapshotPlugin()],
  test: {
    exclude: [...configDefaults.exclude, 'test/node-entry/**'],
    setupFiles: ['./test/utils/setup.ts'],
    browser: {
      enabled: true,
      instances: [
        {
          browser: 'chromium'
        }
      ],
      provider: playwright(),
      headless: true,
      screenshotFailures: false
    }
  }
})
