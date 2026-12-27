import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.SKYBREACH_PREVIEW || 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  timeout: 120_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    actionTimeout: 12_000,
  },
  webServer: process.env.SKYBREACH_PREVIEW
    ? undefined
    : {
        command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: false,
      },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /@duel|@campaign/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@duel|@campaign/ },
    { name: 'android', use: { ...devices['Pixel 5'] }, grep: /@duel|@campaign/ },
    { name: 'iphone', use: { ...devices['iPhone 14'] }, grep: /@duel|@campaign/ },
  ],
})
