import {readJson, escapeHtml} from './shared.js';

export async function showMetadata(file) {
    const {nodes} = await readJson('data/articles.json');
    const byName = new Map(nodes.map(node => [node.file, node]));
    const meta = byName.get(file);
    if (!meta) return;
    document.getElementById('articleMeta').textContent =
        [meta.date, ...meta.tags.map(tag => '#' + tag)].join(' · ');
    const list = document.getElementById('recommendation-list');
    for (const {file, weight} of meta.recommendations || []) {
        const rec = byName.get(file);
        if (!rec) continue;
        const link = document.createElement('a');
        link.className = 'rec-card';
        link.href = 'Reading.html?file=' + encodeURIComponent(file);
        link.innerHTML = `
            <div class="rec-card-meta">${rec.date} · ${Math.round(weight * 100)}% 相关</div>
            <div class="rec-card-title">${escapeHtml(rec.title)}</div>
            <div class="rec-card-excerpt">${escapeHtml(rec.excerpt)}</div>`;
        list.append(link);
    }
    if (list.childElementCount) document.getElementById('recommendation-section').style.display = 'block';
}
