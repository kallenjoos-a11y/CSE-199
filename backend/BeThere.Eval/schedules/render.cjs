// Turns each test schedule's source.html into the file the reader sees:
// schedule.pdf when the folder name ends in "pdf" or "heat-sheet", otherwise
// schedule.png (a "photo": tilted paper on a table). Run from this folder:
//   node render.cjs
// Needs Playwright (npx playwright install chromium if it is missing).
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

;(async () => {
  const browser = await chromium.launch()
  for (const name of fs.readdirSync(__dirname)) {
    const source = path.join(__dirname, name, 'source.html')
    if (!fs.existsSync(source)) continue
    const page = await browser.newPage({ viewport: { width: 1000, height: 1250 } })
    await page.goto('file://' + source)
    if (/(pdf|heat-sheet)$/.test(name)) {
      await page.pdf({ path: path.join(__dirname, name, 'schedule.pdf'), format: 'Letter' })
    } else {
      await page.screenshot({ path: path.join(__dirname, name, 'schedule.png'), type: 'png' })
    }
    console.log('rendered', name)
    await page.close()
  }
  await browser.close()
})()
