import {initTheme, readJson} from './shared.js';
import {initGraphView} from './graph.js';
import {renderTimelineView} from './timeline.js';

function setup({nodes, links}) {
    const input = document.getElementById('searchInput');
    const graphButton = document.getElementById('btnGraph');
    let graph, searchData;
    function switchView(showGraph) {
        for (const id of ['btnGraph', 'graph-view'])
            document.getElementById(id).classList.toggle('active', showGraph);
        for (const id of ['btnTimeline', 'timeline-view'])
            document.getElementById(id).classList.toggle('active', !showGraph);
        if (!showGraph) return graph?.stop();
        try {
            graph ??= initGraphView(nodes, links);
            graph.start();
        } catch (error) {
            console.warn(error);
            graphButton.disabled = true;
            switchView(false);
        }
    }
    graphButton.onclick = () => switchView(true);
    document.getElementById('btnTimeline').onclick = () => switchView(false);
    const query = () => input.value.toLowerCase().trim();
    async function search() {
        const term = query();
        if (!term) return renderTimelineView(nodes);
        switchView(false);
        const matches = text => text.toLowerCase().includes(term);
        const quick = n => matches([n.title, ...n.tags, n.excerpt].join(' '));
        renderTimelineView(nodes.filter(quick), term);
        try {
            searchData ??= readJson('data/search.json');
            const full = await searchData;
            if (query() === term)
                renderTimelineView(nodes.filter(n => quick(n) || matches(full[n.file] || '')), term);
        } catch (error) {
            searchData = null;
            console.warn(error);
            if (query() === term) {
                const note = document.createElement('p');
                note.textContent = '全文暂不可用，仅搜索标题、标签与摘要。';
                document.getElementById('timeline-view').prepend(note);
            }
        }
    }
    input.oninput = search;
    const showInitialView = () => switchView(location.hash === '#graph' ||
        (location.hash !== '#timeline' && window.innerWidth > 768 && !query()));
    window.addEventListener('hashchange', showInitialView);
    showInitialView();
    search();
}

document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    window.addEventListener('scroll', () => {
        document.getElementById('mainHeader').classList.toggle('scrolled', window.scrollY > 10);
    });
    readJson('data/articles.json').then(setup).catch(error => {
        console.error(error);
        document.getElementById('graph-loading').textContent = '文章目录加载失败，请刷新重试。';
    });
});
