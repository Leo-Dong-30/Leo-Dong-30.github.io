import {initTheme} from './shared.js';

async function render(file, keyword) {
    const content = document.getElementById('content');
    const heading = document.getElementById('articleTitle');
    if (!/^\d{6}[^/\\]+\.md$/.test(file)) {
        heading.textContent = '文章链接无效';
        return;
    }
    document.title = heading.textContent = file.slice(6, -3);
    const response = await fetch('Article/' + encodeURIComponent(file));
    if (!response.ok) throw Error(String(response.status));
    const text = await response.text();
    content.textContent = text;
    if (window.marked) {
        content.innerHTML = marked.parse(text.replace(/\]\(image\//g, '](Article/image/'));
    } else {
        content.style.whiteSpace = 'pre-wrap';
    }
    import('./recommendations.js').then(m => m.showMetadata(file)).catch(console.warn);
    window.renderMathInElement?.(content, {
        delimiters: [
            {left:'$$', right:'$$', display:true}, {left:'$', right:'$', display:false},
            {left:'\\(', right:'\\)', display:false}, {left:'\\[', right:'\\]', display:true}
        ], throwOnError:false
    });
    if (keyword && window.Mark) {
        new Mark(content).mark(keyword, {
            done() { content.querySelector('mark')?.scrollIntoView({block:'center'}); }
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    const params = new URLSearchParams(location.search);
    render(params.get('file'), params.get('keyword')).catch(error => {
        console.error(error);
        const content = document.getElementById('content');
        if (!content.textContent.trim()) content.textContent = '文章加载失败，请刷新重试。';
    });
});
