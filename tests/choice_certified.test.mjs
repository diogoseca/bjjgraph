// Certified consumer contract regressions; source fixture intentionally isolated.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ngChoiceValueController,ngChoiceValueView,ngChoiceValueOrder,ngChoiceValuePercent} from '../neural/src/choice-value.src.js';
function fixture() {
  const request={apiVersion:2,revision:1,ruleset:'gi',objective:'max-win/min-loss/min-nontermination',futureStudyPolicy:'no-additional-study-events',state:{id:'s'},horizon:{kind:'actual-roll',episodeCap:9,moveCount:8},requestedActionIds:['b','a']};
  for(const k of ['requestId','contractHash','modelHash','mechanicsHash','graphHash','profileHash','opponentPolicyHash']) request[k]=k;
  const row=actionId=>({stateId:'s',actionId,status:'bounded',policyId:'p',outcomes:{win:.5,loss:.5,explicitNoResult:0,nontermination:0},outcomeBounds:{win:[.49999,.50001],loss:[.49999,.50001],explicitNoResult:[0,0],nontermination:[0,0]},winBounds:[.49999,.500005],secondaryStatus:'unresolved-primary-ties'});
  const response={...request,root:{...row(undefined),selectedActionId:'a'},actions:[row('a'),row('b')],quality:{numericalStatus:'certified',maxWinError:1e-5,coordinateErrorBound:1e-5,policyRegretBound:1e-5,secondaryStatus:'unresolved-primary-ties',tertiaryStatus:'unresolved-primary-loss-ties'},diagnostics:{certificate:'exact-rational-all-action-drift+common-policy-residual+Bellman-supersolution'}};
  const c=ngChoiceValueController(),token=c.begin(request,{handId:'h'});
  return {request,response,c,token};
}
test('bounded primary suggestion does not claim verified secondary optimum or reorder overlapping cards',()=>{
  const {response,c,token}=fixture(); assert.equal(c.accept(token,response),true);
  const s=c.snapshot(),r=s.actions.find(r=>r.actionId==='a'),v=ngChoiceValueView(r,s);
  assert.equal(v.recommended,true);assert.equal(v.recommendationLabel,'Suggested');
  assert.ok(!v.detail.includes('best legal'));assert.ok(!v.notes.some(x=>x.includes('favoring wins, then')));
  assert.deepEqual(ngChoiceValueOrder(['b','a'],s),['b','a']);
});
test('an exact tie: the badge is on the card he has played, and only then',()=>{
  // `a` is the solver's pick, `b` has the same figures bit for bit; ordinals 11 and 22 (v1.421.0, THE DEEPER PLAN)
  const bind=[{actionId:'a',opt:{node:{o:11}}},{actionId:'b',opt:{node:{o:22}}}],badge=(f,rolled,b=bind)=>{
    assert.equal(f.c.accept(f.token,f.response),true);const s=f.c.snapshot();
    assert.deepEqual(ngChoiceValueOrder(['a','b'],s),['a','b'],'the order of the cards never reads it');
    return s.actions.filter(r=>ngChoiceValueView(r,s,b,rolled&&(()=>rolled)).recommended).map(r=>r.actionId);
  };
  const played=(...o)=>({'Mount|Top':Object.fromEntries(o.map(x=>[x,[1,0]]))});
  assert.deepEqual(badge(fixture(),{}),['a'],'neither played');
  assert.deepEqual(badge(fixture(),undefined,undefined),['a'],'no ledger');
  assert.deepEqual(badge(fixture(),played(22)),['b'],'only the other one played');
  assert.deepEqual(badge(fixture(),played(11,22)),['a'],'both played');
  assert.deepEqual(badge(fixture(),played(33)),['a'],'another move played');
  // a hair apart, both read 50%: no tie
  const near=fixture(),b=near.response.actions[1];b.outcomes.win-=1e-6;b.outcomes.loss+=1e-6;
  assert.deepEqual(badge(near,played(22)),['a'],'two that only round to the same percent');
  const wide=fixture();wide.response.actions[1].outcomeBounds.loss=[.49998,.50001];
  assert.deepEqual(badge(wide,played(22)),['a'],'the same middle with other bounds');
  // the exact solver's own pick says which move its future play starts with, so it stays
  const ex=fixture();ex.response.quality={numericalStatus:'exact-rational',maxWinError:0};
  for(const r of [ex.response.root,...ex.response.actions]) {r.status='ready';delete r.winBounds;delete r.outcomeBounds;}
  assert.deepEqual(badge(ex,played(22)),['a'],'an exact solve');
});
test('missing, NaN, excess regret or wrong certificate cannot produce a suggested card',()=>{
  for(const mutate of [r=>delete r.quality.policyRegretBound,r=>r.quality.policyRegretBound=NaN,r=>r.quality.policyRegretBound=.01,r=>r.diagnostics.certificate='other']) {
    const {response,c,token}=fixture();mutate(response);c.accept(token,response);
    assert.ok(c.snapshot().actions.every(r=>!ngChoiceValueView(r,c.snapshot()).recommended));
  }
});
test('valid bounded root/action residual accepted, disjoint same-policy intervals rejected',()=>{
  const {response,c,token}=fixture(),a=response.actions[0];
  a.outcomes.win+=5e-6;a.outcomes.loss-=5e-6;
  c.accept(token,response);assert.equal(c.snapshot().actions.find(r=>r.actionId==='a').status,'bounded');
  const f=fixture(),b=f.response.actions[0];b.outcomes.win=.50004;b.outcomes.loss=.49996;
  b.outcomeBounds.win=[.50003,.50005];b.outcomeBounds.loss=[.49995,.49997];b.winBounds=[.50003,.50005];
  f.c.accept(f.token,f.response);assert.equal(f.c.snapshot().actions.find(r=>r.actionId==='a').status,'unavailable');
});
test('bounded common-policy display uses outcome bounds rather than optimal-continuation upper',()=>{
  const {response,c,token}=fixture();response.actions[0].winBounds=[.49999,.51];
  c.accept(token,response);const s=c.snapshot();assert.equal(ngChoiceValueView(s.actions.find(r=>r.actionId==='a'),s).value,'50%');
});
test('exact reference continues to use verified lexicographic recommendation',()=>{
  const {response,c,token}=fixture();response.quality={numericalStatus:'exact-rational',maxWinError:0};
  for(const r of [response.root,...response.actions]) {r.status='ready';delete r.winBounds;delete r.outcomeBounds;}
  c.accept(token,response);const s=c.snapshot(),v=ngChoiceValueView(s.actions.find(r=>r.actionId==='a'),s);
  assert.equal(v.recommended,true);assert.ok(v.notes.some(x=>x.includes('favoring wins, then')));
});

test('checked float is explicitly unavailable, and incomplete rows are not recommendations',()=>{
  for (const status of ['checked-float','incomplete']) {
    const {response,c,token}=fixture();response.quality.numericalStatus=status;c.accept(token,response);
    const s=c.snapshot();assert.ok(s.actions.every(r=>!ngChoiceValueView(r,s).recommended));
    if(status==='checked-float') assert.ok(s.actions.every(r=>r.status==='error'));
  }
});
test('dedicated coordinate budget is enforced independently of regret',()=>{
  const {response,c,token}=fixture();response.quality.coordinateErrorBound=.01;c.accept(token,response);
  assert.equal(c.snapshot().status,'error');
});
test('real app paint method uses Suggested in badge and accessible label through actual runtime signatures',async()=>{
  const {readFileSync}=await import('node:fs');
  const source=readFileSync(new URL('../neural/src/app.src.jsx',import.meta.url),'utf8');
  const Component=new Function('DCLogic','React',source+'\nreturn Component;')(class {},{createRef:()=>({current:null})});
  const a=new Component({}),f=fixture();f.c.accept(f.token,f.response);
  const opt={node:{ty:'transitions'}},badge={textContent:''},execute={setAttribute:(k,v)=>execute[k]=v};
  a._choiceValues=f.c;a._choiceHandId='h';a._choiceValueBindings=[{opt,actionId:'a'}];
  // WINBAR3 (v1.415.0): the painter also publishes the state's own Win % (`_publishWinView`, the film's seat row's), through the
  // runtime's own formatter. Until then it was `_paintWinThermometer`, which returned at once here (`this.adv`, a class field, is
  // undefined in a unit), so this fixture's runtime never needed the formatter; it is the real one now.
  a._choiceValueRuntime={ngChoiceValueView,ngChoiceValuePercent};a.choiceLabel=()=> 'Move';
  // D-318: the card's move button is painted through the DOM collection API.
  // Keep the same visible-badge and accessible-label assertions below.
  // v1.272.0: the painter names every card through `_cardAria` (the seal's words follow the move's name), which reads
  // the card's own attributes; a card with none is face up and unsealed, so the label is the painter's own, unchanged.
  a._optionCards=[{opt,card:{
    querySelector:s=>s==='[data-choice-recommended]'?badge:s==='[data-choice-execute]'?execute:null,
    querySelectorAll:s=>s==='[data-choice-execute]'?[execute]:[],
    hasAttribute:()=>false,getAttribute:()=>null,
  }}];
  a.paintChoiceValues();assert.equal(badge.textContent,'Suggested');assert.match(execute['aria-label'],/Suggested/);assert.doesNotMatch(execute['aria-label'],/Best/);
  assert.deepEqual(a.currentWinView(),{text:ngChoiceValuePercent(.5,[.49999,.50001]),handId:'h'},"the state's own Win % is published from the root, through the runtime's formatter");
  assert.match(a.currentWinView().text,/^\d+%$/);
});
// THE TWO RULES OF THE PUBLISH STEP (WINBAR-F, v1.416.1; the independent reader of PR #576 broke each and every unit stayed green).
// `paintChoiceValues` publishes the state's own Win % (`_publishWinView`, what the film's seat row prints) (1) only once every own
// card has a value, because only then is the root the backup of cards the player can read, and (2) by the card's own formatter over
// the certified OUTCOME enclosure, so the seat row and the suggested card never print differently at the edge of a display bin.
// The real app method over the real controller; the DOM alone is a stub (cards that hold no node: every paint of them is skipped).
// MUTANTS, each alone on a copy of app.src.jsx against this file, green without it: `_publishWinView(snapshot)` with no gate, and
// the gate read off the snapshot's status alone (no `every` over the cards) -> "before every card has a value" red, each at its
// own half; the bounds left out (`ngChoiceValuePercent(win)`), and `root.winBounds` in place of the outcome's -> "certified
// bounds" red, each at its own line. NOT KILLED, and not coverage: the snapshot's status dropped from the gate with the `every` kept.
// Every own card valued means every action the solve was asked for came back valued, so the status it reads cannot differ there.
async function painted(f,dealt,bound=dealt) {
  const {readFileSync}=await import('node:fs');
  const source=readFileSync(new URL('../neural/src/app.src.jsx',import.meta.url),'utf8');
  const Component=new Function('DCLogic','React',source+'\nreturn Component;')(class {},{createRef:()=>({current:null})});
  const a=new Component({}),opts=Object.fromEntries(dealt.map(id=>[id,{node:{ty:'transitions'}}]));
  a._choiceValues=f.c;a._choiceHandId='h';a._choiceValueRuntime={ngChoiceValueView,ngChoiceValuePercent,ngChoiceValueOrder};a.choiceLabel=()=>'Move';
  a.choiceChance=()=>.5;   // a card's own move %, from the knowledge bundle's scope: not the number under test
  a._choiceValueBindings=bound.map(actionId=>({opt:opts[actionId],actionId}));
  a._optionCards=dealt.map(id=>({opt:opts[id],card:{querySelector:()=>null,querySelectorAll:()=>[],hasAttribute:()=>false,getAttribute:()=>null}}));
  a.paintChoiceValues();
  return {state:a.currentWinView().text,cards:Object.fromEntries(dealt.map(id=>[id,a.choiceValueView(opts[id]).value])),status:f.c.snapshot().status};
}
test("the state's own Win % is not published before every card has a value",async()=>{
  const part=fixture();part.response.actions[1]={stateId:'s',actionId:'b',status:'pending',reason:'pending'};part.c.accept(part.token,part.response);
  assert.deepEqual(await painted(part,['a','b']),{state:'—',cards:{a:'50%',b:'—'},status:'partial'},'one card of two still being worked out: the root has its number and the state prints none');
  const stray=fixture();stray.c.accept(stray.token,stray.response);
  assert.deepEqual(await painted(stray,['a','b','c'],['a','b']),{state:'—',cards:{a:'50%',b:'50%',c:'—'},status:'bounded'},'a dealt card the finished solve did not price: none either');
  const whole=fixture();whole.c.accept(whole.token,whole.response);
  assert.deepEqual(await painted(whole,['a','b']),{state:'50%',cards:{a:'50%',b:'50%'},status:'bounded'},'control: every card has its value, and the state prints its own');
});
test("the state's own Win % is printed from the certified bounds, as the suggested card's is",async()=>{
  const row=(f,win,bounds)=>{for(const r of [f.response.root,...f.response.actions]) {r.outcomes.win=win;r.outcomes.loss=1-win;r.outcomeBounds.win=bounds;r.outcomeBounds.loss=[1-bounds[1],1-bounds[0]];r.winBounds=[...bounds];}};
  const edge=fixture();row(edge,.505,[.50499,.50501]);edge.c.accept(edge.token,edge.response);
  assert.deepEqual(await painted(edge,['a','b']),{state:'50–51%',cards:{a:'50–51%',b:'50–51%'},status:'bounded'},'an enclosure across the edge of a whole percent prints both, never one of them');
  const wide=fixture();for(const r of [wide.response.root,...wide.response.actions]) r.winBounds=[.49999,.51];wide.c.accept(wide.token,wide.response);
  assert.deepEqual(await painted(wide,['a','b']),{state:'50%',cards:{a:'50%',b:'50%'},status:'bounded'},"the outcome's enclosure, not the wider upper of the best continuation");
});
test('endpoint radius must satisfy its own tighter absolute tolerance',()=>{
  const f=fixture();f.request.precision={absoluteProbabilityError:1e-4,policyRegret:1e-3};
  // Begin again: request stamp must include the precision contract being validated.
  f.token=f.c.begin(f.request,{handId:'h'});f.response.precision=f.request.precision;
  f.response.actions[1].outcomeBounds.nontermination=[0,.00015];
  f.c.accept(f.token,f.response);assert.equal(f.c.snapshot().actions.find(r=>r.actionId==='b').status,'unavailable');
});
test('no-result decomposition respects nonzero upper bounds and root recommendation excludes bad first moves',()=>{
  const f=fixture(),b=f.response.actions[1];b.outcomes={win:.1,loss:.9,explicitNoResult:0,nontermination:0};
  b.outcomeBounds={win:[.09999,.10001],loss:[.89999,.90001],explicitNoResult:[0,0],nontermination:[0,.00001]};b.winBounds=[.09999,.10001];
  f.c.accept(f.token,f.response);const s=f.c.snapshot(),v=ngChoiceValueView(s.actions.find(r=>r.actionId==='b'),s);
  assert.equal(v.recommended,false);assert.ok(!v.notes.some(n=>n.includes('highest win chance')));
  assert.ok(v.notes.some(n=>n.includes('0–1% play that never ends')));
});
test('certified independently tighter optimal upper need only intersect the outcome enclosure',()=>{
  const f=fixture();f.response.actions[1].winBounds=[.49999,.499999];f.c.accept(f.token,f.response);
  assert.equal(f.c.snapshot().actions.find(r=>r.actionId==='b').status,'bounded');
});

test('both audited certificate arithmetic routes use the same bounded schema; unknown routes fail closed',()=>{
  for (const arithmetic of ['exact-rational','outward-interval']) {
    const f=fixture();
    f.response.diagnostics.certificate=arithmetic+'-all-action-drift+common-policy-residual+Bellman-supersolution';
    f.c.accept(f.token,f.response);const s=f.c.snapshot();
    assert.equal(s.status,'bounded');assert.equal(ngChoiceValueView(s.actions.find(r=>r.actionId==='a'),s).recommendationLabel,'Suggested');
  }
  for(const certificate of ['outward-interval','float-all-action-drift+common-policy-residual+Bellman-supersolution',null]) {
    const f=fixture();f.response.diagnostics.certificate=certificate;f.c.accept(f.token,f.response);
    assert.equal(f.c.snapshot().status,'error');
  }
  const f=fixture();f.response.diagnostics.certificate='outward-interval-all-action-drift+common-policy-residual+Bellman-supersolution';
  delete f.response.quality.coordinateErrorBound;f.c.accept(f.token,f.response);assert.equal(f.c.snapshot().status,'error');
});
