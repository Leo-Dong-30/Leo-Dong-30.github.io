const {chromium} = require('../.cache/node_modules/playwright-core');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const index = require('../data/articles.json');
const search = require('../data/search.json');
const live = process.argv.includes('--live');
const base = live ? 'https://leo-dong-30.github.io/' : 'http://localhost/';
const latest = index.nodes[0];

async function test(browser) {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    let searches = 0;
    page.on('pageerror', e => { errors.push(e.message); console.log(e.message); });
    page.on('requestfailed', r => console.log(r.url().slice(0,100), r.failure().errorText));
    page.on('request', r => { if (r.url().endsWith('/search.json')) searches++; });
    if (!live) await page.route(base + '**', route => {
        const name = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
        if (!/^(index\.html|Reading\.html|(assets|data|Article)\/.+)$/.test(name) ||
            name.includes('..') || !fs.existsSync(path.join(root,name))) return route.fulfill({status:404});
        return route.fulfill({path:path.join(root, name)});
    });
    await page.goto(base + 'index.html?check=' + Date.now(), {timeout:60000});
    await page.waitForSelector('.graph-node', {state:'attached'});
    assert.equal(await page.locator('.graph-node').count(),index.nodes.length);
    await page.click('#btnTimeline');
    await page.click('#btnGraph');
    await page.click('#themeButton');
    assert.equal(await page.locator('body.dark-mode').count(),1);
    assert.equal(searches,0);
    const term = search[latest.file].split('\n').filter(Boolean).at(-2).slice(-8).trim();
    await page.fill('#searchInput',term);
    await page.waitForSelector('.timeline-title a');
    assert.equal(searches,1);
    await page.locator('.timeline-title a').filter({hasText:latest.title}).first().click();
    await page.waitForSelector('#content p');
    await page.waitForSelector('.rec-link');
    assert.equal(await page.title(),latest.title + ' · 穿行');
    assert.equal(await page.locator('#date').getAttribute('datetime'), latest.date);
    assert.equal(await page.locator('#recommendations section:first-child a').count(),
        Math.min(4, latest.recommendations.length));
    assert.equal(await page.locator('#recommendations section:nth-child(2) a').count(),
        Math.max(0, latest.recommendations.length - 4));
    assert.equal(await page.locator('article').evaluate(el => getComputedStyle(el).fontSize), '19px');
    assert.equal(await page.locator('main').evaluate(el => el.clientWidth), 680);
    await page.goto(base + 'Reading.html?file=' + encodeURIComponent(latest.file));
    await page.waitForSelector('.rec-link');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.route('**/data/articles.json', r => r.fulfill({status:503,body:'offline'}));
    const failedIndex = page.waitForResponse(r => r.url().endsWith('/data/articles.json') && r.status() === 503);
    await page.reload();
    await failedIndex;
    await page.waitForSelector('#content p');
    assert.equal(await page.title(),latest.title + ' · 穿行');
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await page.locator('#date').getAttribute('datetime'), latest.date);
    await page.unroute('**/data/articles.json');
    await page.setViewportSize({width:390,height:844});
    await page.goto(base + 'index.html');
    await page.waitForSelector('#timeline-view.active .timeline-title');
    assert.deepEqual(errors,[]);
    console.log(base, 'PASS graph, theme, search, reader, recommendations, missing index, mobile');
}

(async () => {
    const browser = await chromium.launch({channel:'msedge',headless:true});
    try { await test(browser); } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
