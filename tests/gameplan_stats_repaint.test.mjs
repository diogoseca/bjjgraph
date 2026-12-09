// Actual Train/Practice-row and repaint methods and the eager debt module. Tiny DOM only; no browser,
// model values, build or timer handle. This catches the late planner-arrival seam.
// v1.242.0: the stat row became the drawer's Practice row (owner U56 e). Its due cell IS the row
// (`data-b="due"`), "N new" and the loading states live in its tooltip, and the FGD13 rule — repaint
// in place, never under a pointer — moved with it into `_paintTrain`.
// v1.401.0 (the owner's lab "medal" #10, #34): the row left the drawer's list for its foot, as the GOAL SLAB, drawn once by the
// template (`goalSlabRef`) with the row's handles and painted in place by the same `_paintTrain`: "<n> of <goal> · reach today's
// goal" and a thread, where the row had a pill and "n/goal". The fixture below is that template's slab.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ngGameplanDebt,ngGameplanReviewed} from '../neural/src/gameplan-debt.src.js';
const source=readFileSync(process.env.BJJ_STATS_APP_SOURCE||new URL('../neural/src/app.src.jsx',import.meta.url),'utf8');
class Element {
 attrs={};children=[];listeners={};html='';className='';title='';
 style={props:{},setProperty(k,v){this.props[k]=v;},getPropertyValue(k){return this.props[k]||'';}};
 setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
 hasAttribute(k){return k in this.attrs;}toggleAttribute(k,on){if(on)this.attrs[k]='';else delete this.attrs[k];return !!on;}clientWidth=0;
 set innerHTML(value){this.html=value;}get innerHTML(){return this.html;}
 append(...nodes){this.children.push(...nodes);}appendChild(node){this.children.push(node);return node;}
 addEventListener(type,fn){this.listeners[type]=fn;}click(){this.listeners.click?.();}
 querySelector(selector){
  const m=/\[([\w-]+)(?:="([^"]*)")?\]/.exec(selector);if(!m)return null;
  const walk=(e)=>{for(const c of e.children){if(m[2]==null?c.getAttribute(m[1])!=null:c.getAttribute(m[1])===m[2])return c;const r=walk(c);if(r)return r;}return null;};
  return walk(this);
 }
}
function fixture(){const tasks=[],document={createElement:()=>new Element()};
 const Component=Function('DCLogic','React','document','setTimeout','ngGameplanDebt','ngGameplanReviewed',source+'\nreturn Component;')(
  class {},{createRef:()=>({current:null})},document,fn=>{tasks.push(fn);return tasks.length;},ngGameplanDebt,ngGameplanReviewed);
 const app=Object.create(Component.prototype),drawer=new Element(),session={keys:['Mount|Top'],idx:0,review:{count:1}},calls={panels:0,plans:[]};let plan=null;
 Object.assign(app,{masteredCount:()=>2,gameScore:()=>({score:.5}),_ensureGameplanClock(){},planSummary:()=>plan,
 _epochDay:()=>5,_gameplanDecks:()=>({'Mount|Top':{count:1,exact:true,questions:['q1'],allowed:true}}),srs:{'Mount|Top':{q1:[4,2,3]}},
 _gameplanLoadState:'pending',_gameStudyState:{phase:'pending'},_session:session,drillRef:{current:drawer},drillListRef:{current:new Element()},drillFootRef:{current:null},
 _sessionInline:()=>true,_gameplanProgress:()=>({dayChanged:false,dueCards:1,completed:0,total:1,newDebt:[],blocked:[],complete:false}),
 _paintGameStudyPanel(){calls.panels++;},setDrillHeader(){},openPlanSession(anchor){calls.plans.push(anchor);},openFlashBrowser(){},renderTabSubtitles(){},_paintBeltRow(){}});
 // the template's slab (xdc-template.html): the box with the row's handles, its button, the line and the thread
 const box=new Element(),row=new Element(),line=new Element();box.setAttribute('data-goal-slab','1');box.setAttribute('data-explore-stats','1');
 row.setAttribute('data-b','due');line.setAttribute('data-goal-line','1');row.append(line);box.append(row);drawer.append(box);
 row.addEventListener('click',()=>app._goalPress());app.goalSlabRef={current:box};
 const mount=()=>{app._paintTrain();return{box,row,line};};
 return{app,drawer,session,calls,tasks,mount,plan(value){plan=value;app._gameplanRuntime={ngGameplanSummary:()=> 'real planner summary seam'};}};
}
// "N DUE" LEFT THE DRAWER (owner U171 a, 13 Nov 2026; v1.278.0). Until then this test pinned the owed reviews ON the row:
// the "1 due" pill, `data-due-decks="1"` and a tooltip opening "1 card due · 1 technique · ". The owed pile is no longer the
// day's debt, so it now pins their absence, with today's count against the goal and the loading state kept.
test('absent planner: the Practice row shows today\'s count and the loading state, no due count, and opens Practice',()=>{
 const f=fixture(),{box,row,line}=f.mount();
 assert.equal(box.getAttribute('data-explore-stats'),'1');assert.equal(box.getAttribute('data-gameplan-status'),'pending');
 assert.equal(row.getAttribute('data-new'),null);assert.equal(row.getAttribute('data-due-decks'),null);
 // v1.276.0 (STAGE2-GO 7): the tooltip opens with what a tap does; and (U171 a, this PR) it names no due count
 assert.match(row.title,/^Start today's session · 0 answered today · Suggestions loading/);assert.doesNotMatch(row.title,/0 new|due/);
 // v1.401.0 (#34): the slab's own words, today's count against the goal, never a due count
 assert.equal(line.html,"<b>0</b> of <b>20</b> \u00b7 reach today's goal");assert.doesNotMatch(line.html,/due|ng-dr-pill/);
 assert.equal(box.style.getPropertyValue('--goal'),'0%');assert.equal(box.getAttribute('data-practicing'),null);
 row.click();assert.deepEqual(f.calls.plans,['due']);assert.equal(f.tasks.length,0);
});
test('late loaded planner stats refresh reaches the existing review panel without replacing its queue',()=>{
 const f=fixture(),before=structuredClone(f.session),keys=f.session.keys,{row}=f.mount();
 f.plan({status:'ready',fresh:[{key:'Guard|Top'},{key:'Side Control|Bottom'}],reviewed:[],due:[{key:'Mount|Top'}],dueCards:1});
 f.app._gameStudyState={phase:'idle'};f.app._refreshGameplanUI();f.app._refreshGameplanUI();assert.equal(f.tasks.length,1);
 assert.doesNotThrow(()=>f.tasks.shift()());
 assert.equal(row.getAttribute('data-new'),'2');assert.match(row.title,/· 2 new$/);
 assert.equal(f.calls.panels,1);assert.equal(f.app._gameplanRefresh,null);assert.equal(f.app._session,f.session);assert.equal(f.session.keys,keys);assert.deepEqual(f.session,before);
});
test('loaded empty plan retains loading text while pending and reports assessed zero only when ready',()=>{
 const f=fixture();f.plan({status:'exhausted',fresh:[],reviewed:[],due:[],dueCards:0});
 let {row}=f.mount();assert.match(row.title,/Suggestions loading/);assert.doesNotMatch(row.title,/0 new/);
 f.app._gameStudyState={phase:'ready'};({row}=f.mount());assert.equal(row.getAttribute('data-new'),'0');assert.match(row.title,/· 0 new$/);
});

// FGD13: the row is repainted IN PLACE, so a late refresh never detaches the row under a pointer (or a
// spec's resolved locator). Mutant (tests/artifacts/sidebar_mutants.md): a refresh that re-renders the
// drawer list instead of `_paintTrain` turns this red at "the same row object".
test('a late refresh repaints the mounted Practice row in place and keeps its listener',()=>{
 const f=fixture(),{box,row,line}=f.mount();let clicks=0;row.addEventListener('click',()=>clicks++);
 f.plan({status:'ready',fresh:[{key:'Guard|Top'}],reviewed:[],due:[{key:'Mount|Top'}],dueCards:3});f.app._gameStudyState={phase:'ready'};
 f.app._refreshGameplanUI();f.tasks.shift()();
 assert.equal(f.drawer.children[0],box,'the same block');assert.equal(box.querySelector('[data-b="due"]'),row,'the same row object');
 assert.equal(box.querySelector('[data-goal-line]'),line,'the same line');
 // until v1.278.0: `/>3 due</`, the plan's owed count on the repainted row; the count left the drawer (U171 a)
 assert.doesNotMatch(line.html,/due/);assert.match(line.html,/^<b>0<\/b> of <b>20<\/b>/);assert.equal(box.getAttribute('data-gameplan-status'),'ready');
 row.click();assert.equal(clicks,1,'its listener survived the repaint');
});

// v1.242.0 to v1.358: the Train block lived in the drawer's list, which payload arrivals rebuild, so it was ONE element
// re-appended on every rebuild. v1.401.0: the slab is the template's, outside the list, so no rebuild reaches it; what is
// left of the rule is that a repaint writes the line only when it changed (SIDE-R2 M10: a rewrite under a pointer swallows a
// press). Mutant: `_paintGoal` writing `innerHTML` unconditionally turns this red at "written once".
test('the slab is painted, never rebuilt: a repaint that changes nothing writes nothing',()=>{
 const f=fixture(),first=f.mount();let writes=0;const set=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML').set;
 Object.defineProperty(first.line,'innerHTML',{get(){return this.html;},set(v){writes++;set.call(this,v);},configurable:true});
 f.app._paintTrain();f.app._paintTrain();
 assert.equal(writes,0,'written once, at the first paint');
 first.row.click();assert.deepEqual(f.calls.plans,['due'],'its press is still the door');
});
