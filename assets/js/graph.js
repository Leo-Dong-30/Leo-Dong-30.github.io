import { articleUrl } from './timeline.js';

// Preserve the original composition independently of publication order.
const anchors = new Map(
    Object.entries({
        '261212规训与惩罚的人生.md': [54, 46, 'all'],
        '261128保研之后.md': [9, 58],
        '260429那些他们（2）.md': [67, 32],
        '260426那些他们（1）.md': [71, 52],
        '260421记大同出游.md': [84, 28],
        '260416推荐系统工业界实践1.md': [24, 76],
        '260416推荐系统工业界实践2.md': [12, 85],
        '260415基层中国的治理逻辑.md': [77, 80],
        '260415对《基层中国治理逻辑》的实践补充.md': [90, 70],
        '260407局域网通信的“第一性原理”.md': [32, 7],
        '260406反思技术与内容的平衡.md': [19, 43, 'above'],
        '260404清明游记.md': [94, 12],
        '260403明朝那些事儿的感悟.md': [73, 14, 'wide'],
        '260402学习奇异值分解.md': [51, 91],
        '260401如何阅读一篇推荐系统论文.md': [32, 58],
        '260325国图一日自习.md': [47, 26],
        '260323由信息摄入引出的胡思乱想.md': [53, 66],
        '251205对”双信悖论“的一点思考.md': [35, 84],
        '251203理性决策的贝叶斯思维.md': [44, 73, 'wide'],
        '251125奇特的一生.md': [55, 8, 'above'],
        '251124为什么伟大不能被计划.md': [39, 15],
        '251124部署成功记录.md': [6, 18],
    }),
);
function positions(nodes) {
    const points = new Map();
    for (const n of nodes) if (anchors.has(n.file)) points.set(n.file, anchors.get(n.file));
    // Place subsequent articles oldest first, spreading them into unused space.
    const extra = nodes.filter((n) => !points.has(n.file)).sort((a, b) => a.file.localeCompare(b.file, 'en'));
    for (const { file } of extra) {
        let best = -1,
            point;
        let seed = 0;
        for (const c of file) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
        const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        for (let i = 0; i < 100; i++) {
            const x = 6 + 88 * rand(),
                y = 7 + 86 * rand();
            let gap = Infinity;
            for (const [a, b] of points.values()) gap = Math.min(gap, (a - x) ** 2 + (b - y) ** 2);
            if (gap > best) {
                best = gap;
                point = [x, y];
            }
        }
        points.set(file, point);
    }
    return nodes.map((n) => points.get(n.file));
}

export function initGraphView(articles, links, loadTexts) {
    const nodes = articles.map((n) => ({ ...n })),
        pos = positions(nodes);
    const root = document.getElementById('graph');
    const $ = (s) => root.querySelector(s),
        main = $('#stars'),
        panel = $('aside'),
        canvas = $('canvas'),
        ctx = canvas.getContext('2d');
    const ids = new Map(nodes.map((n, i) => [n.file, i]));
    const edges = links
        .map((l) => [ids.get(l.source), ids.get(l.target)])
        .filter((e) => e.every(Number.isInteger));
    const fmt = (n) => String(n).padStart(3, '0'),
        date = (n) => n.date.replaceAll('-', '.');
    $('#count').textContent = fmt(nodes.length) + ' TEXTS  /  ' + fmt(edges.length) + ' LINKS';
    $('#period').textContent = nodes.length ? date(nodes.at(-1)) + ' — ' + date(nodes[0]) : '暂无文章';
    let texts,
        running = false;
    let w,
        h,
        mobile,
        focus = -1,
        hover = -1,
        idle,
        frame,
        prev = 0,
        near = new Set();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const buttons = nodes.map((n, i) => {
        const b = document.createElement('button'),
            s = document.createElement('span'),
            d = document.createElement('small');
        b.className = 'star graph-node';
        b.setAttribute('aria-label', n.title);
        s.textContent = n.title;
        d.textContent = date(n);
        s.append(d);
        b.append(s);
        main.append(b);
        b.onpointermove = (e) => {
            if (e.pointerType !== 'touch' && hover !== i && (e.movementX || e.movementY)) show(i);
        };
        b.onpointerleave = () => show(-1);
        b.onfocus = () => {
            if (b.matches(':focus-visible')) show(i);
        };
        b.onblur = () => show(-1);
        b.onclick = (event) => {
            select(i);
            if (event.detail === 0) $('aside a').focus({ preventScroll: true });
        };
        return b;
    });
    function wake() {
        root.classList.remove('idle');
        clearTimeout(idle);
        idle = setTimeout(() => root.classList.add('idle'), 2800);
    }
    let waking = false;
    root.onpointermove = wake;
    root.onpointerdown = (event) => {
        waking = event.pointerType === 'touch' && root.classList.contains('idle');
        wake();
    };
    $('.sky-top a').onclick = (event) => {
        // A tap where the hidden exit will appear should only wake the controls.
        if (waking && event.detail) event.preventDefault();
    };
    function show(i) {
        hover = i;
        const a = i < 0 ? focus : i;
        near = new Set([a]);
        for (const [u, v] of edges) {
            if (u === a) near.add(v);
            if (v === a) near.add(u);
        }
        main.classList.toggle('active', a !== -1);
        buttons.forEach((b, j) => b.classList.toggle('hot', j === a && j !== focus));
        draw(performance.now());
    }
    // Reuse the previous reader entry when returning to the article that opened the map.
    function previousArticle() {
        const nav = window.navigation;
        const url = nav?.entries()[nav.currentEntry?.index - 1]?.url;
        if (!url) return;
        const previous = new URL(url);
        if (previous.pathname === new URL('Reading.html', location.href).pathname)
            return previous.searchParams.get('file');
    }
    $('aside a').onclick = (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        if (focus >= 0 && previousArticle() === nodes[focus].file) {
            event.preventDefault();
            history.back();
        }
    };
    let plotHeight;
    function select(i, transition = true) {
        const oldHeight = plotHeight;
        const hash = i < 0 ? '#graph' : '#graph/' + encodeURIComponent(nodes[i].file);
        if (location.hash !== hash) history.replaceState(history.state, '', hash);
        if (focus >= 0) buttons[focus].removeAttribute('aria-pressed');
        if (i >= 0) buttons[i].setAttribute('aria-pressed', 'true');
        focus = i;
        panel.hidden = i < 0;
        root.classList.toggle('locked', i >= 0);
        if (i >= 0) {
            const n = nodes[i];
            $('aside div').textContent = date(n) + '  /  ' + n.char_count + ' 字';
            $('aside h1').textContent = n.title;
            $('aside p').textContent = n.excerpt;
            $('aside a').href = articleUrl(n);
            $('aside a').textContent = previousArticle() === n.file ? '返回原文 ↗' : '阅读全文 ↗';
        }
        layout();
        show(-1);
        if (transition && !reduce.matches && oldHeight && plotHeight !== oldHeight) {
            // Keep hit targets and the canvas aligned as the excerpt takes its place.
            for (const layer of [canvas, main]) {
                layer.animate(
                    [{ transform: 'scaleY(' + oldHeight / plotHeight + ')' }, { transform: 'scaleY(1)' }],
                    { duration: 260, easing: 'ease-out' },
                );
            }
        }
    }
    main.onclick = (e) => {
        if (e.target === main && !waking && focus >= 0) select(-1);
    };
    $('aside button').onclick = () => select(-1);
    function keys(e) {
        if (e.isComposing) return;
        wake();
        if (e.key === 'Escape') {
            if (focus < 0) {
                $('.sky-top a').click();
                return;
            }
            const i = focus;
            select(-1);
            buttons[i].focus({ preventScroll: true });
            show(-1);
        }
    }
    const field = document.createElement('canvas'),
        g = field.getContext('2d');
    function box(c, x, y, r, color) {
        c.fillStyle = color;
        c.fillRect(Math.round(x), Math.round(y), r, r);
    }
    function line(c, x, y, a, b, color, width = 1) {
        c.beginPath();
        c.strokeStyle = color;
        c.lineWidth = width;
        c.moveTo(x, y);
        c.lineTo(a, b);
        c.stroke();
    }
    function cross(c, x, y, r, col) {
        line(c, x - r, y, x + r, y, col);
        line(c, x, y - r, x, y + r, col);
    }
    function layout() {
        w = innerWidth;
        h = innerHeight;
        mobile = w < 680;
        const ratio = Math.min(2, devicePixelRatio);
        for (const c of [canvas, field]) {
            c.width = w * ratio;
            c.height = h * ratio;
            c.getContext('2d').scale(ratio, ratio);
        }
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        const top = h * 0.108,
            bottom = focus < 0 ? h * 0.89 : Math.min(h * 0.71, panel.offsetTop - 27);
        plotHeight = bottom - top;
        const left = w * (mobile ? 0.055 : 0.061),
            right = w - left;
        for (let k = 0; k <= 100; k++) {
            let x = left + ((right - left) * k) / 100,
                y = top + ((bottom - top) * k) / 100;
            if (!mobile || k % 2 === 0) {
                const len = k % 10 === 0 ? 6 : 2;
                line(g, x, top, x, top - len, '#555');
                line(g, x, bottom, x, bottom + len, '#444');
                if (k % 2 === 0) {
                    line(g, left, y, left - len, y, '#555');
                    line(g, right, y, right + len, y, '#555');
                }
            }
        }
        for (let x = 0; x <= 10; x++)
            for (let y = 0; y <= 6; y++) {
                const X = left + ((right - left) * x) / 10,
                    Y = top + ((bottom - top) * y) / 6;
                if (x % 2 === 0 && y % 2 === 0) cross(g, X, Y, 3, '#444');
                else box(g, X, Y, 1, '#555');
            }
        nodes.forEach((n, i) => {
            const [px, py] = pos[i];
            const x = (n.x = left + ((right - left) * px) / 100),
                y = (n.y = top + ((bottom - top) * py) / 100);
            const b = buttons[i];
            b.style.left = x + 'px';
            b.style.top = y + 'px';
            const label = pos[i][2];
            b.classList.toggle('label', !!label && (!mobile || label !== 'wide'));
            b.classList.toggle('above', label === 'above');
            const s = b.firstChild,
                reverse = x + s.offsetWidth > w - 14;
            b.classList.toggle('reverse', reverse);
            s.style.transform = 'none';
            let r = s.getBoundingClientRect();
            s.style.transform = 'translateX(' + Math.max(10 - r.left, Math.min(0, w - 10 - r.right)) + 'px)';
            // Character position sets x, character code sets the vertical spread.
            const text = texts?.[n.file] || n.excerpt || n.title,
                span = Math.min(w * 0.29, Math.sqrt(n.char_count) * (mobile ? 2.8 : 5.7));
            const height = Math.min(h * 0.12, span * 0.39);
            let seed = 1;
            const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
            for (let j = 0; j < text.length; j++) {
                const u = j / text.length - 0.5,
                    code = text.charCodeAt(j),
                    v = (code % 211) / 105 - 1;
                const a = x + span * u,
                    b = y + Math.round((height * v * rand() ** 3 * (1 - Math.abs(u) * 1.8)) / 2) * 2;
                if (a < left || a > right || b < top || b > bottom || rand() < (mobile ? 0.69 : 0.39))
                    continue;
                g.fillStyle = 'rgba(255,255,255,' + (0.1 + rand() * 0.62) * (1 - Math.abs(u) * 1.7) + ')';
                g.fillRect(a, b, rand() > 0.978 ? rand() * 9 : 1, rand() > 0.99 ? 5 : 1);
            }
        });
        draw(performance.now());
    }
    function draw(t) {
        const a = hover < 0 ? focus : hover;
        ctx.clearRect(0, 0, w, h);
        ctx.globalAlpha = a < 0 ? (reduce.matches ? 1 : 0.91 + 0.09 * Math.sin(t * 0.00072)) : 0.42;
        ctx.drawImage(field, 0, 0, w, h);
        ctx.globalAlpha = 1;
        for (const [u, v] of edges) {
            const lit = u === a || v === a;
            line(
                ctx,
                nodes[u].x,
                nodes[u].y,
                nodes[v].x,
                nodes[v].y,
                lit ? '#eee' : a < 0 ? '#696969' : '#303030',
                lit ? 1 : 0.68,
            );
        }
        nodes.forEach(({ x, y }, i) => {
            const active = i === a,
                pulse = reduce.matches ? 0 : Math.sin(t * 0.00072 + i * 2.4);
            ctx.globalAlpha = a < 0 ? 0.84 + pulse * 0.15 : near.has(i) ? 1 : 0.42;
            const r = active ? 3 : 2;
            if (active) {
                cross(ctx, x, y, 17, '#fff');
                ctx.strokeStyle = '#ddd';
                ctx.strokeRect(x - 9.5, y - 9.5, 19, 19);
            } else {
                cross(ctx, x, y, 6 + pulse * 1.3, '#aaa');
            }
            box(ctx, x - r, y - r, r * 2, 'white');
            ctx.globalAlpha = 1;
        });
    }
    function breathe(t) {
        if (t - prev > 65) {
            draw(t);
            prev = t;
        }
        if (!reduce.matches) frame = requestAnimationFrame(breathe);
    }

    function animate() {
        cancelAnimationFrame(frame);
        if (running && !document.hidden) {
            draw(performance.now());
            breathe(performance.now());
        }
    }
    function start(file) {
        running = true;
        wake();
        select(ids.get(file) ?? -1, false);
        if (!texts)
            loadTexts()
                .then((data) => {
                    texts = data;
                    if (running) layout();
                })
                .catch(() => {
                    /* Excerpts still provide a signal. */
                });
        window.addEventListener('resize', layout);
        document.addEventListener('keydown', keys);
        document.addEventListener('visibilitychange', animate);
        reduce.addEventListener('change', animate);
        animate();
    }
    function stop() {
        running = false;
        clearTimeout(idle);
        cancelAnimationFrame(frame);
        window.removeEventListener('resize', layout);
        document.removeEventListener('keydown', keys);
        document.removeEventListener('visibilitychange', animate);
        reduce.removeEventListener('change', animate);
    }
    return { start, stop };
}
