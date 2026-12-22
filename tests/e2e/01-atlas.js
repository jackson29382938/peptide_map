const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const base = process.env.BASE || 'http://localhost:3000'
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const errors = []
  const page = async (width = 1440, height = 900, touch = false) => {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      acceptDownloads: true,
    })
    p.setDefaultTimeout(6000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.on('dialog', (d) => d.accept())
    await p.goto(base)
    await p.waitForSelector('.marker')
    return p
  }
  try {
    const p = await page()
    const click = (s) => p.click(s)
    const tool = async (name) => {
      await click('#tools')
      await click('#menu [data-page=' + name + ']')
    }
    const close = () => click('#close')
    const count = async (s, n) => assert.equal(await p.locator(s).count(), n, s)
    const has = async (s, re) => assert.match(await p.innerText(s), re)
    await count('.group', 7)
    await click('#back')
    await click('.marker:has-text("Upper back")')
    await has('#browse h2', /Upper Back/)
    await click('#reset')
    await click('#labelSwitch')
    await p.waitForSelector('.marker', { state: 'detached' })
    const box = await p.locator('#model').boundingBox()
    await p.mouse.click(box.x + box.width / 2, box.y + box.height * 0.4)
    await p.waitForSelector('#browse h2')
    await click('#reset')
    await click('#labelSwitch')
    await click('#zoomIn')
    await click('#zoomOut')
    await click('#expand')
    assert.equal(await p.isVisible('#explorer'), false)
    await click('#expand')
    await click('#theme')
    await p.reload()
    await p.waitForSelector('body.light .marker')
    await click('#theme')
    await p.keyboard.press('/')
    await p.keyboard.type('acl tear')
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('Enter')
    await has('#browse h2', /Knee/)
    assert.match(await p.locator('#browse .topic-row').first().innerText(), /BPC-157/)
    assert.equal(await p.getAttribute('.research-link', 'data-study'), 'acl tear')
    const papers = '**/api/research?*'
    await p.route(papers, (route) =>
      route.fulfill({
        json: {
          source: 'PubMed',
          total: 1,
          items: [
            {
              title: 'Collagen peptides and ligament tears',
              peptide: 'collagen peptides',
              url: 'https://pubmed.ncbi.nlm.nih.gov/42666580/',
            },
          ],
        },
      }),
    )
    await click('.research-link')
    await p.waitForSelector('#papers .peptide-tag')
    assert.equal(await p.inputValue('#studies input'), 'acl tear')
    const url = new URL(await p.getAttribute('#papers .spread a', 'href'))
    assert.match(url.searchParams.get('term'), /peptide\*\[ti\]/)
    await close()
    await p.unroute(papers)
    await click('[data-save]')
    await p.reload()
    await click('.actions [data-page=saved]')
    await has('#content', /Knee/)
    await click('#content [data-region]')
    await click('[data-save]')
    await click('#reset')
    console.log('PASS map selection, zoom, theme, keyboard and saved regions')
    let ids = new Set()
    for (let i = 0; i < 7; i++) {
      await click('[data-group="' + i + '"]')
      const items = await p
        .locator('#browse [data-region]')
        .evaluateAll((nodes) => nodes.map((b) => [b.dataset.region, b.innerText]))
      for (const [id, label] of items) {
        await click('[data-region="' + id + '"]')
        assert.equal(await p.innerText('#browse h2'), label)
        const topicCount = await p.locator('#browse .topic-row [data-study]').count()
        assert(topicCount >= 2)
        await count('#browse .topic-row a[href^="https://pubmed.ncbi.nlm.nih.gov/"]', topicCount)
        await count('#browse .injuries', 1)
        await click('[data-return]')
        ids.add(id)
      }
      await click('[data-return]')
    }
    assert.equal(ids.size, 79)
    console.log('PASS all 79 region details')
    await p.fill('#query', 'shoulder pain')
    await has('#browse', /Rotator cuff/)
    await p.fill('#query', 'bpc 157')
    await click('#browse [data-entry=bpc157]')
    await click('#content [data-save]')
    await click('[data-compare]')
    await p.selectOption('#add', 'tb500')
    await p.selectOption('#add', 'semaglutide')
    await count('.compare article', 3)
    assert(await p.isDisabled('#add'))
    assert(await p.locator('#clearCompare:focus').count())
    await click('[data-remove=tb500]')
    await count('.compare article', 2)
    await click('#clearCompare')
    await count('.compare article', 0)
    assert(await p.isEnabled('#add'))
    await close()
    await click('nav [data-page=library]')
    await count('#entries button', 34)
    await p.fill('#filter', 'Wegovy')
    await count('#entries button', 1)
    await p.fill('#filter', '<img onerror=alert()>')
    await count('#entries img', 0)
    await click('#clear')
    for (const id of await p
      .locator('#entries button')
      .evaluateAll((nodes) => nodes.map((b) => b.dataset.entry))) {
      await click('#entries [data-entry="' + id + '"]')
      assert((await p.locator('#content article a[href^="https://"]').count()) > 0, id)
      if (id === 'semaglutide') {
        await has('.trial', /14\.9%/)
        await has('.trial', /2\.4%/)
      }
      await click('#previous')
    }
    await close()
    console.log('PASS library filters, 34 cited entries and comparison')
    await click('#tools')
    await p.keyboard.press('ArrowDown')
    assert.equal(await p.getAttribute('#menu :focus', 'data-page'), 'calculator')
    await p.keyboard.press('Enter')
    await p.fill('[name=mass]', '5')
    await p.fill('[name=volume]', '2')
    await has('#calc output', /Concentration.*2.5 mg\/mL/)
    await click('[aria-controls=units]')
    assert(await p.isHidden('#calc'))
    await click('[aria-controls=calc]')
    assert.equal(await p.inputValue('[name=mass]'), '5')
    for (const [name, val] of Object.entries({ mass: '5', volume: '2', amount: '250' }))
      await p.fill('[name=' + name + ']', val)
    await has('#calc output', /2.5 mg\/mL · 0.1 mL · 10 U-100/)
    await p.selectOption('[name=unit]', 'mg')
    await has('#calc output', /exceeds total/)
    await p.fill('[name=amount]', '2')
    await p.selectOption('[name=capacity]', '0.3')
    await has('#calc output', /exceeds selected/)
    await p.fill('[name=volume]', '0')
    await has('#calc output', /positive/)
    for (let i = 0; i < 3; i++) await click('#more')
    await count('#solutions article', 4)
    assert(await p.isDisabled('#more'))
    await click('[type=reset]')
    await count('#solutions article', 1)
    await click('[aria-controls=units]')
    for (const [from, to, factor] of [
      ['mg', 'mcg', 1000],
      ['ml', 'marks', 100],
    ]) {
      await p.fill('[name=' + from + ']', '1')
      assert.equal(await p.inputValue('[name=' + to + ']'), String(factor))
      await p.fill('[name=' + to + ']', '5')
      assert.equal(await p.inputValue('[name=' + from + ']'), String(5 / factor))
    }
    await click('#units [type=reset]')
    assert.equal(await p.inputValue('[name=marks]'), '')
    await close()
    assert(await p.locator('#tools:focus').count())
    await tool('journal')
    await p.selectOption('[name=peptide]', 'bpc157')
    await p.fill('[name=notes]', '=1+1')
    await click('#log button')
    await p.reload()
    await tool('journal')
    await has('#records', /=1\+1/)
    const download = p.waitForEvent('download')
    await click('#csv')
    assert.match(require('fs').readFileSync(await (await download).path(), 'utf8'), /"'=1\+1"/)
    await click('[data-delete]')
    await has('#records', /No entries/)
    await close()
    await tool('assistant')
    await p.fill('#ask input', 'What is Wegovy?')
    await click('#ask button')
    await has('#answer', /Semaglutide/)
    await close()
    await tool('guide')
    await click('[data-topic="Injury recovery"]')
    await click('#read')
    await has('#content', /BPC-157/)
    await click('#again')
    await close()
    await tool('vendors')
    await count('.company-card', 22)
    await p.fill('#companies-filter', 'bachem')
    await count('.company-card', 1)
    await click('#companies-clear-filter')
    await count('.company-card', 22)
    await close()
    await p.route('**/api/contact', (r) =>
      r.fulfill({
        json: r.request().method() === 'GET' ? { formAvailable: true } : { success: true },
      }),
    )
    await click('footer button')
    await p.fill('[name=email]', 'test@example.org')
    await p.fill('[name=message]', 'Testing contact')
    await click('#contact button')
    await p.waitForSelector('output:has-text("sent")')
    await close()
    console.log('PASS calculator, conversions, journal, lookup, quiz, vendors and mocked contact')
    const paper = {
      title: 'Test study',
      year: 2020,
      url: 'https://pubmed.ncbi.nlm.nih.gov/42885452/',
    }
    await p.route('**/api/research?*', (r) =>
      r.fulfill({ json: { source: 'PubMed', total: 11, items: Array(10).fill(paper) } }),
    )
    await click('nav [data-page=research]')
    await click('[data-study="BPC-157"]')
    await click('#next')
    await p.waitForSelector('text=Page 2')
    await click('#prev')
    await p.selectOption('[name=year]', { index: 1 })
    await p.selectOption('[name=sort]', 'recent')
    await p.waitForSelector('#papers article')
    await close()
    await p.unroute('**/api/research?*')
    for (const url of [
      '/pages/medical-disclaimer.html',
      '/pages/link-disclaimer.html',
      '/pages/references.html',
      '/BPC-157_interactive_dashboard.html',
    ]) {
      const res = await p.goto(base + url)
      assert(res.ok())
      await p.waitForSelector('h1')
      if (url.includes('dashboard')) await click('article:first-of-type summary')
    }
    await p.goto(base + '/?compound=ss31')
    await has('#title', /Elamipretide/)
    console.log('PASS research pagination and filters, references and deep links')
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ]) {
      const m = await page(width, height, true)
      assert(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await m.tap('#back')
      await m.tap('.marker:has-text("Knee")')
      await m.waitForSelector('#browse h2')
      if (width < 761) {
        await m.tap('.intro button')
        await m.tap('#browseBtn')
        await m.fill('#query', 'BPC157')
        await m.tap('[data-entry=bpc157]')
        await m.tap('#close')
        await m.tap('.intro button')
        await m.tap('#mobile')
        await m.tap('#menu [data-page=library]')
        await m.waitForSelector('#entries')
        await m.tap('#close')
        await m.tap('#mobile')
        await m.tap('#menu [data-page=calculator]')
        for (const id of ['calc', 'units']) {
          await m.tap('[aria-controls=' + id + ']')
          assert(await m.isVisible('#' + id))
          assert(await m.locator('#content').evaluate((el) => el.scrollWidth <= el.clientWidth))
        }
      }
      await m.close()
    }
    assert.deepEqual(errors, [])
    console.log('PASS responsive layouts and touch interactions')
  } finally {
    await browser.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
