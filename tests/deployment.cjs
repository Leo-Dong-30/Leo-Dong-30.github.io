// Run the actual plugin with a simulated clock, Pages responses and external browser.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const opened = [], notices = [], timers = new Map();
let now = 0, online;
const obsidian = {Plugin:class { addCommand() {} }, Modal:class {}, Notice:class {
    constructor(message) { notices.push(message); }
}};
const plugin = {exports:{}};
function schedule(fn,delay,repeat=false) {
    const item = {fn,delay,repeat,at:now+delay};
    timers.set(item,item);
    return item;
}
async function advance(ms) {
    const target = now+ms;
    while (true) {
        const next = [...timers.values()].sort((a,b)=>a.at-b.at)[0];
        if (!next || next.at>target) break;
        now = next.at;
        if (next.repeat) next.at+=next.delay;
        else timers.delete(next);
        await next.fn();
    }
    now=target;
}
const name='261212一篇 测试.md', commit='a'.repeat(40);
const body='新正文';
const node={file:name,char_count:3,excerpt:body,tags:['测试']};
const expected={name,commit,count:3,excerpt:body,tags:node.tags,pinned:true,selected:null,
    sha256:createHash('sha256').update(body).digest('hex')};
const context={
    module:plugin, Date:{now:()=>now}, AbortController,
    setTimeout:schedule, setInterval:(f,d)=>schedule(f,d,true),
    clearInterval:t=>timers.delete(t),clearTimeout:t=>timers.delete(t),
    require:id=>id==='obsidian'?obsidian:id==='electron'?{shell:{openExternal:u=>opened.push(u)}}:require(id),
    fetch:async address=>{
        const url=new URL(address);
        assert.equal(url.origin,'https://leo-dong-30.github.io');
        assert.ok(url.searchParams.has('v'));
        if (!online) throw Error('offline');
        if (url.pathname==='/data/articles.json') return Response.json({nodes:online.nodes});
        if (url.pathname==='/data/home.json') return Response.json({pinned:online.pin});
        assert.equal(decodeURIComponent(url.pathname),'/Article/'+name);
        return new Response(online.body);
    }
};
vm.runInNewContext(fs.readFileSync(require.resolve('../tools/writing/main.js'),'utf8'), context);
(async()=>{
    const app=new plugin.exports();
    app.onload();
    app.report({message:'offline'});
    assert.equal(timers.size,0);
    const start=()=>app.report({message:'pushed',deployment:expected});
    start();
    await advance(10000);
    online={nodes:[],body,pin:name};
    await advance(10000);
    online.nodes=[node]; online.body='旧正文';
    await advance(10000);
    online.body=body; online.pin=null;
    await advance(10000);
    assert.equal(opened.length,0);
    online.pin=name;
    await advance(10000);
    assert.deepEqual(opened,['https://leo-dong-30.github.io/Reading.html?file='+encodeURIComponent(name)+'&v='+commit]);
    assert.equal(timers.size,0);
    online=null;
    start();
    await advance(300000);
    assert.match(notices.at(-1),/5 分钟/);
    assert.equal(timers.size,0);
    online={nodes:[node],body,pin:name};
    start(); start();
    await advance(20000);
    assert.equal(opened.length,2);
    start(); app.onunload();
    assert.equal(timers.size,0);
    console.log('PASS stale body, index, pin, failure, timeout, single open, unload');
})().catch(e=>{console.error(e);process.exitCode=1});
