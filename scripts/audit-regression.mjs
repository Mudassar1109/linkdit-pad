import assert from "node:assert/strict";
import { createServer } from "vite";
import { JSDOM } from "jsdom";

// Regression checks load the actual TypeScript modules via Vite. IPC and
// subscription responses are synthetic; no production data or disk is touched.
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:1420" });
for (const key of ["window", "document", "localStorage", "sessionStorage", "DOMParser", "Node", "Element", "HTMLElement", "navigator", "HTMLAnchorElement", "MutationObserver", "getComputedStyle"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: key === "window" ? dom.window : dom.window[key] });
}
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
window.HTMLAnchorElement.prototype.click = () => {};
globalThis.fetch = async () => { throw new Error("External network disabled during audit regression tests"); };
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });

try {
   const tests=[]; const check=(name,condition)=>{tests.push({name,pass:!!condition}); assert.ok(condition, name); console.log('PASS:',name)};
   const { useEditorStore: store } = await server.ssrLoadModule("/src/store/useEditorStore.ts");
   const save=await server.ssrLoadModule("/src/lib/saveDocument.ts");
   const toolbar=await server.ssrLoadModule("/src/components/layout/Toolbar.tsx");
   const formats=await server.ssrLoadModule("/src/lib/fileFormats.ts");
   const loader=await server.ssrLoadModule("/src/lib/loaders/ldp-loader.ts");
   const session=await server.ssrLoadModule("/src/lib/sessionStore.ts");
   const confirm=await server.ssrLoadModule("/src/store/useConfirmStore.ts");
   const trash=await server.ssrLoadModule("/src/lib/trash.ts");
   const { useTrashStore: trashStore }=await server.ssrLoadModule("/src/store/useTrashStore.ts");
   const sanitizer=await server.ssrLoadModule("/src/lib/sanitizeDocumentHtml.ts");
   const authclient=await server.ssrLoadModule("/src/lib/auth/client.ts");
   const authstore=await server.ssrLoadModule("/src/store/useAuthStore.ts");
   const auth=authstore.useAuthStore;
   const rpc=authclient.supabase.rpc.bind(authclient.supabase);
   let writes=[], failing=false, cancelDialog=false, gate=null, signal=null;
   const original=window.__TAURI_INTERNALS__;
   window.__TAURI_INTERNALS__={...original,invoke:async(cmd,payload,options)=>{
     if(cmd==='plugin:fs|write_text_file'){ const item={path:decodeURIComponent(options.headers.path),content:new TextDecoder().decode(payload)};writes.push(item); if(signal){signal();signal=null} if(gate)await gate; if(failing)throw new Error('simulated disk full'); return null}
     if(cmd==='plugin:dialog|save') return cancelDialog?null:'/tmp/mock-save.ldp';
     if(cmd.includes('listen'))return 0; if(cmd.includes('is_maximized'))return false; return null;
   }};
   const create=(text,path=null)=>{const id=store.getState().openTab({mode:'plain'});if(path)store.getState().markSaved(id,path);store.getState().updateContent(id,text);return id;};
   const a=create('alpha <literal>','/tmp/a.txt'); const b=create('beta','/tmp/b.txt');
   const target=await save.saveTabDocument(a); check('Non-focused save writes the requested document only',target.status==='saved'&&target.clean&&writes.at(-1).path==='/tmp/a.txt'&&writes.at(-1).content==='alpha <literal>');
   store.getState().updateContent(a,'edited version one');
   let unblock; gate=new Promise(r=>unblock=r);let writing=new Promise(r=>signal=r);const pending=save.saveTabDocument(a);await writing;store.getState().updateContent(a,'edited version two');unblock();gate=null;const old=await pending;check('In-flight save cannot mark newer edit clean',old.status==='saved'&&!old.clean&&store.getState().tabs[a].meta.isDirty);
   failing=true;const failed=await save.saveTabDocument(a);check('Write failure keeps dirty document',failed.status==='error'&&store.getState().tabs[a].meta.isDirty);failing=false;
   const c=create('unsaved text');cancelDialog=true;let close=toolbar.closeTabSafely(c);await Promise.resolve();let msg=confirm.useConfirmStore.getState();msg.close();msg.resolve('save');let closed=await close;check('Cancel Save As keeps unsaved tab',!closed&&!!store.getState().tabs[c]);
   cancelDialog=false;close=toolbar.closeTabSafely(c);await Promise.resolve();msg=confirm.useConfirmStore.getState();msg.close();msg.resolve('save');closed=await close;check('Confirmed successful Save As closes target',closed&&!store.getState().tabs[c]&&writes.at(-1).path==='/tmp/mock-save.ldp');
   failing=true;close=toolbar.closeTabSafely(a);await Promise.resolve();msg=confirm.useConfirmStore.getState();msg.close();msg.resolve('save');closed=await close;check('Failed save keeps tab open',!closed&&!!store.getState().tabs[a]);failing=false;
   confirm.useConfirmStore.getState().show('first');let next=await confirm.useConfirmStore.getState().show('second');check('Second confirmation cannot overwrite pending confirmation',next==='cancel');msg=confirm.useConfirmStore.getState();msg.close();msg.resolve('cancel');
   const empty=formats.serializeLdp('', 'plain','Empty');check('Blank LDP round trip',formats.deserializeLdp(empty).content===''&&loader.loadLdp(empty).mode==='plain');
   const literal='  <tag>\n\n  source  '; const ldp=formats.serializeLdp(literal,'code','Literal');check('LDP code and whitespace round trip',loader.loadLdp(ldp).content===literal&&loader.loadLdp(ldp).mode==='code');
   check('Plain text output retains angle brackets',formats.prepareContentForSave(literal,'plain','A','txt')===literal);
   check('Plain HTML export escapes literal tags',formats.prepareContentForSave(literal,'code','A','html').includes('&lt;tag&gt;'));
   check('Rich TXT preserves line breaks and entities',formats.prepareContentForSave('<p>A &amp; B</p><p>C</p>','rich','A','txt')==='A & B\n\nC');
   const dirty=store.getState().tabs[a];session.saveCrashRecovery({[a]:{...dirty,content:'',meta:{...dirty.meta,isDirty:true}}});check('Recovery includes deletion to empty document',session.loadCrashRecovery()[a].content==='');
   const safe=sanitizer.sanitizeDocumentHtml('<p style="color:red">hello <strong>world</strong></p><iframe src="https://invalid.test"></iframe><a href="javascript:void(0)">unsafe</a><img src="data:image/png;base64,AAAA" onerror="void(0)">');
   check('HTML sanitizer removes active content and keeps formatting',!safe.includes('iframe')&&!safe.includes('javascript:')&&!safe.includes('onerror')&&safe.includes('<strong>world</strong>')&&safe.includes('color:red'));
   const quota=create('only copy'); const storagePrototype=Object.getPrototypeOf(localStorage); const setItem=storagePrototype.setItem;
   storagePrototype.setItem=function(key,value){if(key==='linkdit-pad-trash')throw new Error('simulated quota');return setItem.call(this,key,value)};
   trash.moveTabToTrash(store.getState().tabs[quota]);check('Trash storage failure keeps original document',!!store.getState().tabs[quota]&&!trashStore.getState().entries.some(e=>e.id===quota));
   storagePrototype.setItem=setItem;
   trash.moveTabToTrash(store.getState().tabs[quota]);check('Trash snapshot persists before closing',!store.getState().tabs[quota]&&trashStore.getState().entries.some(e=>e.id===quota));
   trash.restoreTrashEntry(quota);check('Restored document is dirty and recoverable',store.getState().tabs[quota].meta.isDirty&&store.getState().tabs[quota].content==='only copy');
   const disk=create('file','/tmp/trash.txt');trash.moveTabToTrash(store.getState().tabs[disk]);const entry=trashStore.getState().entries.find(e=>e.id===disk);
   const invoke=window.__TAURI_INTERNALS__.invoke;window.__TAURI_INTERNALS__.invoke=async(cmd,...args)=>{if(cmd==='plugin:fs|exists')throw new Error('simulated permission denied');return invoke(cmd,...args)};
   await trash.purgeTrashEntries([entry]);check('Denied filesystem purge retains trash snapshot',trashStore.getState().entries.some(e=>e.id===disk));
   window.__TAURI_INTERNALS__.invoke=invoke;
   let resolvers=[];authclient.supabase.rpc=()=>new Promise(resolve=>resolvers.push(resolve));auth.setState({user:{id:'A'},session:null,entitlements:['previous']});const one=auth.getState().refreshEntitlements();const two=auth.getState().refreshEntitlements();resolvers[1]({data:{plan_key:'free',entitlements:[],subscription:null},error:null});await two;resolvers[0]({data:{plan_key:'pro',entitlements:['history.enabled'],subscription:null},error:null});await one;check('Stale entitlement response cannot restore old access',auth.getState().entitlements.length===0);
   auth.setState({entitlements:['history.enabled']});const err=auth.getState().refreshEntitlements();resolvers[2]({data:null,error:new Error('offline')});await err;check('Failed server entitlement check clears access',auth.getState().entitlements.length===0);
   const oldSession=auth.getState().refreshEntitlements();auth.getState().setSession(null);resolvers[3]({data:{plan_key:'pro',entitlements:['history.enabled'],subscription:null},error:null});await oldSession;check('Logout invalidates in-flight entitlement request',auth.getState().entitlements.length===0);
   authclient.supabase.rpc=rpc;window.__TAURI_INTERNALS__=original;

   console.log(`Audit regression: ${tests.length}/${tests.length} checks passed (mocked IPC, JSDOM).`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await server.close();
  dom.window.close();
}
process.exit(process.exitCode ?? 0);
