import {escapeHtml} from './shared.js';

export function renderTimelineView(articles, term = '') {
    const container = document.getElementById('timeline-view');
    if(articles.length === 0) {
        container.innerHTML = `<p style="text-align:center; padding: 60px; color: var(--text-secondary);">暂无包含 "${escapeHtml(term)}" 的信号...</p>`;
        return;
    }

    container.innerHTML = articles.map(item => `
        <div class="timeline-item" onclick="this.classList.toggle('fixed')">
            <div class="timeline-marker"></div>
            <div class="timeline-content-row">
                <span class="timeline-date">${item.date}</span>
                <h2 class="timeline-title">
                    <a href="Reading.html?file=${encodeURIComponent(item.file)}${term ? '&keyword=' + encodeURIComponent(term) : ''}"
                    onclick="event.stopPropagation()">${escapeHtml(item.title)}</a>
                </h2>
            </div>
            <p class="timeline-excerpt">${escapeHtml(item.excerpt) || '无摘要内容...'}</p>
        </div>
    `).join('');
}
