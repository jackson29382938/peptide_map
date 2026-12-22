const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const base = process.env.BASE || 'http://localhost:3000'
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const p = await browser.newPage({ viewport: { width: 1200, height: 750 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(5000)
    await p.route('**/assets/FinalBaseMesh.obj', (r) => r.abort())
    await p.goto(base)
    await p.waitForSelector('text=3D view unavailable')
    await p.fill('#query', 'shoulder')
    await p.locator('[data-region]').first().click()
    assert.match(await p.textContent('#browse h2'), /Deltoid/)
    await p.unroute('**/assets/FinalBaseMesh.obj')
    await p.reload()
    await p.waitForSelector('.marker')
    const { x, y, width, height } = await p.locator('#model').boundingBox()
    await p.mouse.move(x + width * 0.22, y + height / 2)
    await p.mouse.down()
    await p.mouse.move(x + width * 0.22 + 240, y + height / 2, { steps: 8 })
    await p.mouse.up()
    await p.waitForSelector('#back[aria-pressed="true"]')
    assert.equal(await p.locator('#browse h2').count(), 0)
    await p.click('#reset')
    await p.click('nav [data-page=research]')
    const search = '**/api/research?*'
    await p.route(search, (r) => r.abort())
    await p.fill('#studies input', 'trial')
    await p.click('#studies button')
    await p.waitForSelector('[data-retry]')
    await p.unroute(search)
    const paper = {
      pmid: '123',
      title: '<b>Test</b>',
      url: 'https://pubmed.ncbi.nlm.nih.gov/123/',
      abstract: 'Abstract text',
    }
    await p.route(search, (r) =>
      r.fulfill({
        headers: { 'X-Study-Discussion': 'enabled' },
        json: { source: 'Europe PMC', total: 1, items: [paper] },
      }),
    )
    const actions = []
    await p.route('**/api/study-*', (r) => {
      actions.push(r.request().postDataJSON())
      return r.fulfill({ json: { success: true } })
    })
    await p.route('**/api/study-interactions/123', (r) =>
      r.fulfill({ json: { upvotes: 4, downvotes: 2, comments: [{ comment_text: '<b>Safe</b>' }] } }),
    )
    await p.click('[data-retry]')
    await p.waitForSelector('.notice')
    await p.click('summary:has-text("Abstract")')
    await p.waitForSelector('text=Abstract text')
    await p.click('summary:has-text("Discussion")')
    await p.waitForSelector('text=Helpful · 4')
    await p.click('[data-vote="1"]')
    await p.fill('#papers textarea', 'Mock comment')
    await p.click('#papers form .secondary')
    await p.waitForSelector('#papers form .secondary:enabled')
    assert.equal(actions[0].vote, 1)
    assert.equal(actions[1].comment_text, 'Mock comment')
    assert.equal(await p.locator('#papers b').count(), 0)
    await p.click('#close')
    await p.route('**/api/contact', (r) => r.fulfill({ json: { formAvailable: false } }))
    await p.click('footer button')
    await p.waitForSelector('#contactOptions:has-text("email app")')
    assert(await p.isVisible('a[href^="mailto:"]'))
    assert.equal(await p.locator('#contact button').count(), 0)
    await p.click('#close')
    await p.unroute('**/api/contact')
    await p.route('**/api/contact', (r) =>
      r.request().method() === 'GET'
        ? r.fulfill({ json: { formAvailable: true } })
        : r.fulfill({ status: 429, json: { error: 'Too many requests' } }),
    )
    await p.click('footer button')
    await p.fill('[name=email]', 'person@example.com')
    await p.fill('[name=message]', 'Mock contact message')
    await p.click('#contact button')
    await p.waitForSelector('text=Too many requests')
    assert(await p.isEnabled('#contact button'))
    await p.click('#close')
    await p.setViewportSize({ width: 844, height: 390 })
    await p.click('#mobile')
    await p.click('#menu [data-page=calculator]')
    await p.waitForSelector('#calc')
    assert(await p.evaluate(() => document.querySelector('dialog').scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    console.log(
      'PASS missing model, drag, API retry, fallback, abstracts, mocked discussions, contact failure and landscape',
    )
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
