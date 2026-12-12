export function escapeHtml(value = '') {
    const span = document.createElement('span');
    span.textContent = value;
    return span.innerHTML;
}

export function fetchContent(path) {
    const version = new URLSearchParams(location.search).get('v');
    if (/^[a-f0-9]{40}$/.test(version)) path += '?v=' + version;
    return fetch(path, {cache: 'no-cache'});
}

export async function readJson(path) {
    const response = await fetchContent(path);
    if (!response.ok) throw Error(path + ' ' + response.status);
    return response.json();
}

export function initTheme() {
    const button = document.getElementById('themeButton');
    const dark = () => document.body.classList.contains('dark-mode');
    function update() {
        const name = dark() ? 'sun' : 'moon';
        button.innerHTML = window.feather?.icons[name].toSvg({width: 18}) || (dark() ? '☀' : '☾');
    }
    if (localStorage.getItem('theme') === 'dark') document.body.classList.add('dark-mode');
    window.feather?.replace();
    update();
    button.onclick = () => {
        document.body.classList.toggle('dark-mode');
        localStorage.setItem('theme', dark() ? 'dark' : 'light');
        update();
    };
}
