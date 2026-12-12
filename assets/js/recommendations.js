import {readJson} from './shared.js';

export async function showMetadata(file) {
    const {nodes} = await readJson('data/articles.json');
    const byName = new Map(nodes.map(node => [node.file, node]));
    const meta = byName.get(file);
    if (!meta) return;

    const tags = document.getElementById('tags');
    // Older notes sometimes include a standalone tag line at either end.
    const content = document.getElementById('content');
    for (const p of [content.firstElementChild, content.lastElementChild]) {
        if (p?.matches('p') && !p.children.length &&
            p.textContent.trim().split(/\s+/).every(t => t.startsWith('#') && meta.tags.includes(t.slice(1)))) {
            p.remove();
        }
    }
    for (const tag of meta.tags) {
        const link = document.createElement('a');
        link.href = 'index.html#timeline/' + encodeURIComponent(tag);
        link.textContent = '#' + tag;
        link.setAttribute('aria-label', '查看文集中的「' + tag + '」');
        tags.append(link);
    }

    const sky = document.createElement('a');
    sky.id = 'viewInGraph';
    sky.href = 'index.html#graph/' + encodeURIComponent(file);
    sky.textContent = '在星空中查看这篇文章 ↗';
    tags.append(sky);

    // catalog.py orders the four closest matches before the two distant ones.
    const suggested = meta.recommendations || [];
    for (const [label, refs] of [
        ['Related', suggested.slice(0, 4)],
        ['Serendipity', suggested.slice(4, 6)]
    ]) {
        const articles = refs.map(ref => byName.get(ref.file)).filter(Boolean);
        if (!articles.length) continue;
        const section = document.createElement('section');
        const title = document.createElement('h2');
        title.textContent = label;
        section.append(title);
        for (const rec of articles) {
            const link = document.createElement('a');
            link.className = 'rec-link';
            link.href = 'Reading.html?file=' + encodeURIComponent(rec.file);
            const text = document.createElement('span');
            text.textContent = rec.title;
            const date = document.createElement('time');
            date.dateTime = rec.date;
            date.textContent = rec.date.replaceAll('-', '.');
            link.append(text, date);
            section.append(link);
        }
        document.getElementById('recommendations').append(section);
    }
}
