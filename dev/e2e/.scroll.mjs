import {chromium} from 'playwright'
const b = await chromium.launch()
const p = await b.newPage({ignoreHTTPSErrors: true, viewport: {width: 1400, height: 900}})
await p.goto('http://localhost:3333/structure/menu;menu-big')
const field = p.locator('[data-testid="field-items"]')
await field.locator('li').first().waitFor({timeout: 60000})
await p.waitForTimeout(1500)
// Expand the list if it's capped, then scroll to the last row
const showAll = field.getByRole('button', {name: /Show all/})
if (await showAll.count()) {
  await showAll.first().click()
  await p.waitForTimeout(800)
}
await field.hover()
for (let i = 0; i < 6; i++) {
  await p.mouse.wheel(0, 900)
  await p.waitForTimeout(250)
}
await p.waitForTimeout(800)
// The lowest row title still inside the viewport
const handles = await field.getByText(/^Group \d+$/).all()
let last
for (const h of handles) {
  const box = await h.boundingBox()
  if (box && box.y > 100 && box.y < 820) last = h
}
const scroller = () =>
  p.evaluate(() => {
    const el = [...document.querySelectorAll('*')].find(
      (e) =>
        e.scrollHeight > e.clientHeight + 50 &&
        getComputedStyle(e).overflowY.match(/auto|scroll/) &&
        e.querySelector('[data-testid="field-items"]'),
    )
    return el ? Math.round(el.scrollTop) : -1
  })
const before = await scroller()
const target = last
const label = (await target.innerText()).split('\n')[0]
await target.click()
await p.waitForTimeout(1500)
const during = await scroller()
await p.screenshot({path: process.argv[2] + '-open.png'})
await p.keyboard.press('Escape')
await p.waitForTimeout(1200)
const after = await scroller()
console.log(JSON.stringify({clicked: label, before, during, after}))
await p.screenshot({path: process.argv[2] + '-closed.png'})
await b.close()
