import {initTheme, readJson} from './shared.js';
import {archive, articleUrl, entry} from './timeline.js';

const byId = id => document.getElementById(id);
let graph, searchData;
const input = byId('searchInput');

function loadTexts() {
    searchData ??= readJson('data/search.json').catch(error => {
        searchData = null;
        throw error;
    });
    return searchData;
}

async function showGraph(nodes, links, file) {
    const current = location.hash;
    const loading = byId('graph-loading');
    try {
        const module = await import('./graph.js');
        if (location.hash !== current) return;
        graph ??= module.initGraphView(nodes, links, loadTexts);
        graph.start(file);
        loading.hidden = true;
    } catch (error) {
        console.error(error);
        loading.hidden = false;
        loading.textContent = '星图暂时无法加载，请稍后重试。';
    }
}

function setupSearch(nodes) {
    const bar = byId('searchBar');
    const trigger = byId('openSearch');
    const matches = byId('matches');
    const results = byId('results');
    const status = byId('status');
    let origin, position, focus, timer;

    function showResults(active) {
        if (matches.hidden === !active) return;
        matches.hidden = !active;
        origin.hidden = active;
    }

    async function update() {
        const term = input.value.trim().toLowerCase();
        clearTimeout(timer);
        if (!term) {
            showResults(false);
            return;
        }
        let texts = {}, warning = '';
        timer = setTimeout(() => {
            status.textContent = '正在搜索…';
            results.replaceChildren();
            showResults(true);
        }, 250);
        try {
            texts = await loadTexts();
        } catch {
            warning = '仅搜索标题、标签与摘录 · ';
        }
        if (bar.hidden || term !== input.value.trim().toLowerCase()) return;
        clearTimeout(timer);
        results.innerHTML = nodes.map(n => entry(n, term, texts[n.file])).join('');
        const count = results.childElementCount;
        status.textContent = warning + (count ? count + ' 篇' : '没有找到相关文章');
        showResults(true);
    }

    function open() {
        if (bar.hidden) {
            origin = document.querySelector('main > div:not([hidden])');
            position = window.scrollY;
            focus = document.activeElement;
            trigger.parentElement.hidden = true;
            trigger.setAttribute('aria-expanded', 'true');
            bar.hidden = false;
            window.scrollTo(0, 0);
        }
        input.focus({preventScroll:true});
    }
    function close(restore = true) {
        if (bar.hidden) return;
        clearTimeout(timer);
        input.value = '';
        bar.hidden = true;
        trigger.parentElement.hidden = false;
        trigger.setAttribute('aria-expanded', 'false');
        if (restore) {
            showResults(false);
            (focus === document.body ? trigger : focus).focus({preventScroll:true});
            window.scrollTo(0, position);
        } else matches.hidden = true;
    }

    trigger.onclick = event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        open();
    };
    byId('dismiss').onclick = () => close();
    input.oninput = event => { if (!event.isComposing) update(); };
    input.oncompositionend = update;
    document.addEventListener('keydown', event => {
        if (!byId('graph').hidden || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === '/' && bar.hidden && !event.target.isContentEditable) {
            event.preventDefault();
            open();
        } else if (event.key === 'Escape' && !bar.hidden) {
            event.preventDefault();
            close();
        } else if (event.target === input && !matches.hidden) {
            if (event.key === 'Enter') results.firstElementChild?.click();
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                results.firstElementChild?.focus();
            }
        }
    });
    results.onkeydown = event => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            if (event.key === 'ArrowUp') (event.target.previousElementSibling || input).focus();
            else event.target.nextElementSibling?.focus();
        }
    };
    document.addEventListener('click', event => {
        if (!bar.hidden && matches.hidden && !bar.contains(event.target) && event.target !== trigger) close();
    });
    return {open, close};
}

function setup({nodes, links}, preferences) {
    const pinned = nodes.find(n => n.file === preferences.pinned);
    if (pinned) {
        const anchor = byId('pin').querySelector('a');
        anchor.href = articleUrl(pinned);
        anchor.textContent = pinned.title;
        byId('pin').hidden = false;
    }
    for (const n of nodes) n.excerpt = preferences.excerpts?.[n.file] || n.excerpt;
    byId('latest').innerHTML = nodes.slice(0,5).map(n => entry(n)).join('');
    byId('loading').hidden = true;
    const pages = {home:'', timeline:'文集', graph:'星空', about:'关于'};
    const search = setupSearch(nodes);
    function route() {
        search.close(false);
        const hash = location.hash.slice(1);
        const [key, tag = ''] = hash.split('/');
        const page = Object.hasOwn(pages, key) ? key : 'home';
        document.title = pages[page] ? pages[page] + ' · 穿行' : '穿行';
        for (const id of Object.keys(pages)) byId(id).hidden = id !== page;
        for (const link of document.querySelectorAll('header nav a')) {
            if (link.hash === '#' + page) link.setAttribute('aria-current','page');
            else link.removeAttribute('aria-current');
        }
        graph?.stop();
        window.scrollTo(0,0);
        let decoded = '';
        try { decoded = decodeURIComponent(tag); } catch {}
        document.querySelector('body > header').hidden = page === 'graph';
        document.body.classList.toggle('in-graph', page === 'graph');
        if (page === 'timeline') archive(nodes, decoded);
        if (page === 'graph') showGraph(nodes, links, decoded);
        if (key === 'search') {
            history.replaceState(null, '', location.pathname + location.search);
            search.open();
        }
    }
    byId('topics').onwheel = e => {
        const bar = e.currentTarget;
        if (e.deltaX || e.ctrlKey || !e.deltaY) return;
        const start = bar.scrollLeft;
        bar.scrollLeft += e.deltaY;
        if (bar.scrollLeft !== start) e.preventDefault();
    };
    window.addEventListener('hashchange', route);
    route();
}

initTheme();
Promise.all([readJson('data/articles.json'), readJson('data/home.json').catch(() => ({}))])
    .then(([catalog, preferences]) => setup(catalog, preferences))
    .catch(error => {
        console.error(error);
        byId('loading').hidden = false;
        byId('loading').textContent = '文章目录加载失败，请刷新重试。';
    });
