import {escapeHtml} from './shared.js';

function highlight(text, term) {
    if (!term) return escapeHtml(text);
    const i = text.toLowerCase().indexOf(term);
    if (i < 0) return escapeHtml(text);
    return escapeHtml(text.slice(0, i)) + '<mark>' + escapeHtml(text.slice(i, i + term.length)) +
        '</mark>' + escapeHtml(text.slice(i + term.length));
}

export function articleUrl(node, term = '') {
    return 'Reading.html?file=' + encodeURIComponent(node.file) +
        (term ? '&keyword=' + encodeURIComponent(term) : '');
}

export function entry(node, term = '', full = '') {
    let excerpt = node.excerpt;
    if (term && full) {
        const text = full
            .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1')
            .replace(/^\s*(?:#{1,6}\s+|[-*>]\s+|```\w*|---$)/gm, '')
            .replace(/\*\*|~~|`/g, '')
            .replace(/\s+/g, ' ').trim();
        const offset = text.toLowerCase().indexOf(term);
        if (offset >= 0) {
            const start = Math.max(0, offset - 28);
            const end = offset + term.length + 65;
            excerpt = (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
        }
    }
    if (term && ![node.title, ...node.tags, excerpt, full].some(t => t.toLowerCase().includes(term))) return '';
    return `<a class="entry" href="${articleUrl(node, term)}">
        <h2><span>${highlight(node.title, term)}</span><time datetime="${node.date}">${node.date.replaceAll('-', '.')}</time></h2>
        <p>${highlight(excerpt, term)}</p>
    </a>`;
}

export function archive(nodes, filter) {
    const topics = document.getElementById('topics');
    const counts = new Map();
    for (const n of nodes) for (const tag of n.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    const tags = [...counts.keys()].sort((a,b) => counts.get(b) - counts.get(a));
    topics.replaceChildren();
    for (const tag of ['', ...tags]) {
        const a = document.createElement('a');
        a.href = tag ? '#timeline/' + encodeURIComponent(tag) : '#timeline';
        a.textContent = tag || '全部';
        if (filter === tag) a.setAttribute('aria-current', 'true');
        topics.append(a);
    }
    topics.querySelector('[aria-current]')?.scrollIntoView({inline:'nearest',block:'nearest'});
    const years = document.getElementById('years');
    let last = '';
    years.innerHTML = nodes.filter(n => !filter || n.tags.includes(filter)).map(n => {
        const year = n.date.slice(0,4);
        const title = last === year ? '' : '<h2>' + year + '</h2>';
        last = year;
        return `${title}<div class="archive-row">
            <a href="${articleUrl(n)}"><time datetime="${n.date}">${n.date.slice(5).replace('-', '.')}</time>
                <span>${escapeHtml(n.title)}</span></a>
            <button type="button" aria-expanded="false" title="展开或收起摘录">+</button>
            <p hidden>${escapeHtml(n.excerpt)}</p>
        </div>`;
    }).join('') || '这个标签下暂无文章。';
    years.querySelectorAll('button').forEach(button => {
        const excerpt = button.nextElementSibling;
        button.setAttribute('aria-label', button.previousElementSibling.querySelector('span').textContent + '的摘录');
        button.onclick = () => {
            excerpt.hidden = !excerpt.hidden;
            button.textContent = excerpt.hidden ? '+' : '−';
            button.setAttribute('aria-expanded', String(!excerpt.hidden));
        };
    });
}
