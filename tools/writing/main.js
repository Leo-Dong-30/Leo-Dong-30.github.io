const {Plugin, Modal, Notice, MarkdownView} = require('obsidian');
const {execFile} = require('child_process');
const path = require('path');
const {createHash} = require('crypto');
const site = 'https://leo-dong-30.github.io/';

async function isLive(expected, signal) {
    const {name, commit} = expected;
    const version = '?v=' + commit + '-' + Date.now();
    async function get(resource) {
        const response = await fetch(site + resource + version, {
            cache:'no-store', credentials:'omit', signal
        });
        if (!response.ok) throw Error(String(response.status));
        return response;
    }
    const [catalog, home, body] = await Promise.all([
        get('data/articles.json').then(r => r.json()),
        get('data/home.json').then(r => r.json()),
        get('Article/' + encodeURIComponent(name)).then(r => r.text())
    ]);
    const node = catalog.nodes.find(n => n.file === name);
    return node && node.char_count === expected.count && node.excerpt === expected.excerpt &&
        JSON.stringify(node.tags) === JSON.stringify(expected.tags) &&
        (home.pinned === name) === expected.pinned && (home.excerpts?.[name] ?? null) === expected.selected &&
        createHash('sha256').update(body.replace(/\r\n/g, '\n')).digest('hex') === expected.sha256;
}

class Confirm extends Modal {
    constructor(app, preview, submit) {
        super(app);
        this.preview = preview;
        this.submit = submit;
    }
    onOpen() {
        const p = this.preview, el = this.contentEl;
        el.createEl('h2', {text: (p.fresh ? '发表 · ' : '更新 · ') + p.title});
        if (p.pinned) el.createEl('p', {text:'本文将作为首页唯一置顶。'});
        if (p.unpin) el.createEl('p', {text:'取消本文的首页置顶。'});
        el.createEl('p', {text:'摘录 · '+p.excerpt});
        el.createEl('p', {text: p.count + ' 字 · ' + p.images.length + ' 张本地图片。全文和以下图片将公开并保留在 Git 历史中。'});
        for (const name of p.images) el.createEl('small', {text:name}).style.display='block';
        const body = el.createEl('pre', {text:p.body});
        Object.assign(body.style, {maxHeight:'40vh', overflow:'auto', whiteSpace:'pre-wrap'});
        const buttons = el.createDiv({cls:'modal-button-container'});
        buttons.createEl('button',{text:'取消'}).onclick=()=>this.close();
        buttons.createEl('button',{text:'确认公开',cls:'mod-cta'}).onclick=()=>{
            this.close();
            this.submit();
        };
    }
}

module.exports = class Writing extends Plugin {
    onload() {
        this.watches = new Map();
        this.addCommand({id:'publish',name:'发表当前文章',callback:()=>this.run(false)});
        this.addCommand({id:'retry',name:'重试推送',callback:()=>this.run(true)});
        for (const [id,name] of [
            ['pin','置顶当前文章'], ['unpin','取消当前文章置顶'],
            ['excerpt','设为文章摘录'], ['auto','恢复自动摘录']
        ]) this.addCommand({id,name,editorCallback:(editor,view)=>this.choose(id,editor,view)});
    }
    onunload() {
        for (const stop of this.watches.values()) stop();
        this.watches = null;
    }
    report(result) {
        new Notice(result.message,10000);
        const expected = result.deployment;
        if (!expected || !this.watches) return;
        const {name, commit} = expected;
        this.watches.get(name)?.();
        const deadline = Date.now() + 300000;
        let request;
        const stop = () => {
            clearInterval(interval);
            clearTimeout(timeout);
            request?.abort();
            this.watches.delete(name);
        };
        const timeout = setTimeout(() => {
            stop();
            new Notice('已推送，5 分钟内未能确认上线。请稍后查看博客，无需重复发表。',12000);
        },300000);
        const interval = setInterval(async () => {
            if (request || Date.now() >= deadline) return;
            request = new AbortController();
            const limit = setTimeout(() => request.abort(), 9500);
            let live = false;
            try {
                live = await isLive(expected, request.signal);
            } catch {
                // A cached response, a temporary 404 or a network error can clear on the next poll.
            } finally {
                clearTimeout(limit);
                request.abort();
                request = null;
            }
            if (!live || this.watches?.get(name) !== stop || Date.now() >= deadline) return;
            stop();
            const url = site + 'Reading.html?file=' + encodeURIComponent(name) + '&v=' + commit;
            try {
                await require('electron').shell.openExternal(url);
                new Notice('已上线 · ' + name.slice(6,-3));
            } catch {
                new Notice('文章已上线，未能打开默认浏览器。请到博客首页查看。',12000);
            }
        },10000);
        this.watches.set(name,stop);
    }
    async choose(id,editor,view) {
        if (this.busy || !view.file) return;
        const key=view.file.path;
        if (!/^(写作|已发表)\/[^/]+\.md$/.test(key)) return new Notice('请在写作或已发表目录中使用');
        const text=editor.getSelection().trim();
        if (id==='excerpt' && (!text || [...text].length>240))
            return new Notice('请先选中 1 至 240 字的原文');
        const drafts=await this.loadData() || {};
        const choice=drafts[key] ??= {};
        if (id==='pin' || id==='unpin') choice.pin=id==='pin';
        else choice.excerpt=id==='auto' ? '' : text;
        await this.saveData(drafts);
        new Notice('已记下选择。确认发表或更新本文时生效。');
    }
    call(action, args=[], options={}) {
        const root = this.app.vault.adapter.getBasePath();
        const script = path.join(root,this.manifest.dir,'publish.py');
        return new Promise((resolve,reject)=>{
            const child=execFile('D:/Blog/.venv/Scripts/python.exe',
            ['-I',script,action,...args,'--options'],{windowsHide:true,maxBuffer:16000000,
                env:{...process.env,Path:'D:/Git/cmd;'+process.env.Path}},
            (err,out)=>{
                try {
                    if(err) throw err;
                    const result=JSON.parse(out);
                    if(result.error) throw Error(result.error);
                    resolve(result);
                } catch(e) { reject(e); }
            });
            child.stdin.on('error',reject);
            child.stdin.end(JSON.stringify(options));
        });
    }
    async run(retry) {
        if(this.busy) return;
        this.busy=true;
        try {
            if(retry) return this.report(await this.call('retry'));
            const view=this.app.workspace.getActiveViewOfType(MarkdownView);
            if(!view?.file) throw Error('请先打开文稿');
            await view.save();
            const file=view.file, original=file.path;
            const options=(await this.loadData())?.[original] || {};
            const p=await this.call('preview',[original],options);
            p.unpin=options.pin===false;
            new Confirm(this.app,p,async()=>{
                if(this.busy) return;
                this.busy=true;
                try {
                    new Notice('正在更新索引和推荐，随后推送…');
                    const result=await this.call('publish',[original,p.token],options);
                    this.report(result);
                    const drafts=await this.loadData();
                    if (drafts?.[original] && JSON.stringify(drafts[original])===JSON.stringify(options)) {
                        delete drafts[original];
                        await this.saveData(drafts);
                    }
                    if(p.fresh && file.path===original)
                        await this.app.fileManager.renameFile(file,'已发表/'+p.name);
                } catch(e) { new Notice(e.message,15000); }
                finally {this.busy=false;}
            }).open();
        } catch(e) { new Notice(e.message,12000); }
        finally { this.busy=false; }
    }
};
