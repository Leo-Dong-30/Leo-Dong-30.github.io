import {initTheme} from './shared.js';

function setupContents(content) {
    const headings = [...content.querySelectorAll('h2')];
    if (headings.length < 3 || content.textContent.replace(/\s/g, '').length < 1300) return;
    const details = document.getElementById('contents');
    const desktop = matchMedia('(min-width: 1140px)');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const adapt = () => { details.open = desktop.matches; };
    desktop.addEventListener('change', adapt);
    adapt();
    details.hidden = false;
    const links = headings.map((heading, i) => {
        heading.id = 'section-' + (i + 1);
        const link = document.createElement('a');
        link.href = '#' + heading.id;
        link.textContent = heading.textContent;
        link.onclick = event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.preventDefault();
            if (!desktop.matches) details.open = false;
            heading.tabIndex = -1;
            heading.focus({preventScroll: true});
            heading.scrollIntoView({behavior: motion.matches ? 'instant' : 'smooth'});
        };
        details.querySelector('nav').append(link);
        return link;
    });
    let current;
    function update() {
        const i = headings.findLastIndex(h => h.getBoundingClientRect().top <= 110);
        const next = links[Math.max(0, i)];
        if (next === current) return;
        current?.removeAttribute('aria-current');
        next.setAttribute('aria-current', 'location');
        current = next;
    }
    window.addEventListener('scroll', update, {passive: true});
    window.addEventListener('resize', update);
    update();
}

function setupImages(content) {
    const dialog = document.querySelector('dialog');
    const large = dialog.querySelector('img');
    dialog.onclick = () => dialog.close();
    dialog.onclose = () => large.removeAttribute('src');
    for (const image of content.querySelectorAll('img')) {
        image.loading = 'lazy';
        image.decoding = 'async';
        if (image.closest('a')) continue;
        image.tabIndex = 0;
        image.setAttribute('role', 'button');
        image.setAttribute('aria-label', '放大图片 ' + image.alt);
        image.onclick = () => {
            large.src = image.currentSrc || image.src;
            large.alt = image.alt;
            dialog.showModal();
        };
        image.onkeydown = event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                image.click();
            }
        };
    }
}

async function render(file, keyword) {
    const content = document.getElementById('content');
    const heading = document.getElementById('articleTitle');
    if (!/^\d{6}[^/\\]+\.md$/.test(file)) {
        heading.textContent = '文章链接无效';
        return;
    }
    heading.textContent = file.slice(6, -3);
    document.title = heading.textContent + ' · 穿行';
    const date = document.getElementById('date');
    date.dateTime = '20' + file.slice(0, 2) + '-' + file.slice(2, 4) + '-' + file.slice(4, 6);
    date.textContent = date.dateTime.replaceAll('-', '.');

    const response = await fetch('Article/' + encodeURIComponent(file));
    if (!response.ok) throw Error(String(response.status));
    const text = await response.text();
    content.textContent = text;
    if (window.marked) {
        const template = document.createElement('template');
        template.innerHTML = marked.parse(text.replace(/\]\(image\//g, '](Article/image/'));
        content.replaceChildren(template.content);
        setupImages(content);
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
    setupContents(content);
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    if (keyword && window.Mark) {
        new Mark(content).mark(keyword, {
            exclude: ['.katex *'],
            done() { content.querySelector('mark')?.scrollIntoView({block:'center'}); }
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    if (document.referrer && new URL(document.referrer).origin === location.origin &&
        new URL(document.referrer).pathname === new URL('index.html', location.href).pathname) {
        document.getElementById('home').onclick = event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || history.length < 2) return;
            event.preventDefault();
            history.back();
        };
    }
    const params = new URLSearchParams(location.search);
    render(params.get('file'), params.get('keyword')).catch(error => {
        console.error(error);
        const content = document.getElementById('content');
        if (!content.textContent.trim()) content.textContent = '文章加载失败，请刷新重试。';
    });
});
