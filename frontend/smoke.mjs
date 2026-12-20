import { webkit } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await webkit.launch({})
try {
 const page = await browser.newPage({viewport:{width:393,height:720}})
 const issues = []
 page.on('pageerror', e => issues.push(String(e)))
 page.on('request', req => {if (/^https?:/.test(req.url()) && !req.url().startsWith('http://127.0.0.1:9417/')) issues.push(req.url())})
 await page.goto(process.env.URL_TEST || new URL('./dist/index.html',import.meta.url).href)
 await page.getByText('Aurora', {exact:true}).first().waitFor({timeout:8000})
 console.log(await page.locator('body').innerText(), issues)
 assert.deepEqual(issues, [])
} finally { await browser.close() }
