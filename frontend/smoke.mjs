import { webkit } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await webkit.launch({})
try {
  const page = await browser.newPage({ viewport: { width: 393, height: 720 } })
  page.setDefaultTimeout(12000)
  const issues = []
  page.on('pageerror', e => issues.push(String(e)))
  page.on('request', req => { if (/^https?:/.test(req.url())) issues.push(req.url()) })
  await page.goto(new URL('./dist/index.html', import.meta.url).href)
  await page.getByText('Aurora', { exact: true }).first().waitFor()
  await page.getByText('Загрузки', { exact: true }).first().click()
  await page.getByRole('searchbox', { name: 'Поиск приложений' }).fill('Aurora')
  await page.locator('.downloads-table').getByRole('checkbox', { name: 'Aurora', exact: true }).click()
  await page.getByRole('button', { name: 'Раздать', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  const confirm = dialog.getByRole('button', { name: 'Раздать', exact: true })
  if (await confirm.count()) await confirm.click()
  await dialog.getByText('Имитировать установку').click()
  await dialog.locator('.installation-status-success').waitFor()
  console.log(await dialog.innerText())
  assert.deepEqual(issues, [])
} finally { await browser.close() }
