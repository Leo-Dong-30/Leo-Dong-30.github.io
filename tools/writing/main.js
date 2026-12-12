const {Plugin, Modal, Notice, MarkdownView} = require('obsidian');
const {execFile} = require('child_process');
const path = require('path');

class Confirm extends Modal {
    constructor(app, preview, submit) {
        super(app);
        this.preview = preview;
        this.submit = submit;
    }
    onOpen() {
        const p = this.preview, el = this.contentEl;
        el.createEl('h2', {text: (p.fresh ? '发表 · ' : '更新 · ') + p.title});
        el.createEl('p', {text: p.count + ' 字 · ' + p.images.length + ' 张本地图片。全文和以下图片将公开并保留在 Git 历史中。'});
        if (p.backupWarning) el.createEl('p', {text:p.backupWarning});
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
        let saving = false;
        const backup = async () => {
            if (saving || this.busy) return;
            saving = true;
            try { await this.call('backup'); }
            catch (e) { new Notice('本地备份失败，原稿仍在 Writing。' + e.message); }
            finally { saving = false; }
        };
        this.app.workspace.onLayoutReady(backup);
        this.registerInterval(window.setInterval(backup, 15 * 60 * 1000));
        this.addCommand({id:'publish',name:'发表当前文章',callback:()=>this.run(false)});
        this.addCommand({id:'retry',name:'重试推送',callback:()=>this.run(true)});
    }
    call(...args) {
        const root = this.app.vault.adapter.getBasePath();
        const script = path.join(root,this.manifest.dir,'publish.py');
        return new Promise((resolve,reject)=>execFile('D:/Blog/.venv/Scripts/python.exe',
            ['-I',script,...args],{windowsHide:true,maxBuffer:16000000,
                env:{...process.env,Path:'D:/Git/cmd;'+process.env.Path}},
            (err,out)=>{
                try {
                    if(err) throw err;
                    const result=JSON.parse(out);
                    if(result.error) throw Error(result.error);
                    resolve(result);
                } catch(e) { reject(e); }
            }));
    }
    async run(retry) {
        if(this.busy) return;
        this.busy=true;
        try {
            if(retry) return new Notice((await this.call('retry')).message,10000);
            const view=this.app.workspace.getActiveViewOfType(MarkdownView);
            if(!view?.file) throw Error('请先打开文稿');
            await view.save();
            const file=view.file, original=file.path;
            const p=await this.call('preview',original);
            new Confirm(this.app,p,async()=>{
                if(this.busy) return;
                this.busy=true;
                try {
                    new Notice('正在更新索引和推荐，随后推送…');
                    const result=await this.call('publish',original,p.token);
                    new Notice(result.message,12000);
                    if(p.fresh && file.path===original)
                        await this.app.fileManager.renameFile(file,'已发表/'+p.name);
                } catch(e) { new Notice(e.message,15000); }
                finally {this.busy=false;}
            }).open();
        } catch(e) { new Notice(e.message,12000); }
        finally { this.busy=false; }
    }
};
