import { MARKETS, EXPIRIES, getDataMode, sampleExpiries, getStrikeOptions, makeLeg, setChain } from './data.js';
import { analyzeStrategy, scenarioPayoff, expiryPayoff, daysToExpiry } from './engine.js';

export function createComparison({context, heading, chart, bind, feed, toast, num, money, icon, formatDate}) {
  const drafts = new Map();
  const titles = ['Strategy A', 'Strategy B', 'Combined'];
  let selected, draft, instrument, dates, pending;
  const fresh = () => ({spot:instrument.spot, days:0, iv:0});
  const options = (items, value, label=String) => items.map(item =>
    `<option value="${item}" ${item===value?'selected':''}>${label(item)}</option>`).join('');
  const root = () => document.querySelector('#comparison');

  function render(contentOnly=false) {
    const {market, client, busy} = context();
    const live = getDataMode()==='live';
    instrument = live ? market : MARKETS.find(m=>m.symbol===selected) || market;
    dates = live ? EXPIRIES.map(e=>e.value) : sampleExpiries(instrument.symbol).map(e=>e.value);
    const top = heading('Compare strategies','Build two positions on one index and see how they work together.','STRATEGY LAB') +
      '<div id="feed-state">'+feed()+'</div>';
    if (!dates.length || !Number.isFinite(instrument.spot) || (live && (!client || busy))) {
      return top+'<div class="card chart-empty">Choose the closing snapshot or connect a market feed to load contracts.</div>';
    }
    const id = getDataMode()+instrument.symbol;
    if (!drafts.has(id)) {
      const sides = ['CE','PE'].map(type=>{
        try {return [makeLeg(instrument,dates[0],{type})];} catch {return [];}
      });
      drafts.set(id,{sides,scenarios:titles.map(fresh)});
    }
    draft = drafts.get(id);
    queueMicrotask(update);
    return (contentOnly?"":top)+`<section id="comparison">
      <div class="cmp-header"><label>Underlying ${live?instrument.symbol:`<select data-cmp-index>${options(MARKETS.map(m=>m.symbol),instrument.symbol)}</select>`}</label>
      <strong>${num(instrument.spot,2)}</strong><span>${live?'Change the index in Strategy builder':'Modeled premiums · editable per unit'}</span></div>
      <div class="cmp-grid">${draft.sides.map(editor).join('')}</div>
      <div class="cmp-grid">${titles.map((title,i)=>`<section class="card cmp-result" data-result="${i}">
        <div class="cmp-title"><h2>${title}${i===2?' · A + B':''}</h2><span data-date></span></div>
        <div data-output></div><div data-controls></div><div data-table></div>
      </section>`).join('')}</div></section>`;
  }

  function editor(legs,i) {
    return `<section class="card cmp-editor" data-side="${i}">
      <div class="cmp-title"><h2>${titles[i]}</h2><button class="btn small" data-add ${legs.length>=24?'disabled':''}>${icon('plus')}Add leg</button></div>
      ${legs.map((leg,j)=>{
        const strikes=getStrikeOptions(instrument.symbol,leg.expiry,leg.type);
        const select=(field,label,values,display)=>`<label>${label}<select data-key="${field}">${values.includes(leg[field])?'':'<option disabled selected>Unavailable</option>'}${options(values,leg[field],display)}</select></label>`;
        return `<div class="cmp-leg" data-row="${j}">
          ${select('expiry','Expiry',dates,d=>formatDate(d))}
          ${select('strike','Strike',strikes,k=>num(k))}
          ${select('type','Type',['CE','PE'])}
          ${select('side','Side',['buy','sell'],v=>v==='buy'?'Buy':'Sell')}
          <label>Lots<input type="number" min="1" max="100" step="1" required data-key="lots" value="${leg.lots}"></label>
          <label>Premium ₹<input type="number" min="0" max="10000000" step="any" required data-key="premium" value="${leg.premium.toFixed(2)}"></label>
          <small>${leg.quantityUnits} units · ${leg.entryPriceSource==='manual'?'Manual':getDataMode()==='live'?'Quoted':'Model'}</small>
          <button class="text-btn" data-remove aria-label="Remove ${titles[i]} leg ${j+1}">${icon('trash')}Remove</button>
        </div>`;
      }).join('') || '<p>Add a leg to begin.</p>'}
    </section>`;
  }

  function update() {
    if(!root())return;
    const now=new Date().toISOString();
    const {rate,error,status}=context();
    const live=getDataMode()==='live';
    const stale=live&&(error||!instrument.quoteAvailable||!instrument.asOf||
      (status!=='closed'&&Date.now()-Date.parse(instrument.asOf)>90000));
    root().querySelectorAll('[data-result]').forEach((box,i)=>{
      const legs=i===2?draft.sides.flat():draft.sides[i];
      const missing=i===2?draft.sides.some(side=>!side.length):!legs.length;
      const invalid=legs.some(l=>!Number.isFinite(l.iv)||!daysToExpiry(l.expiry,now));
      const output=box.querySelector('[data-output]'), controls=box.querySelector('[data-controls]');
      const table=box.querySelector('[data-table]'), date=box.querySelector('[data-date]');
      if(missing||invalid||stale){
        output.innerHTML=`<p class="cmp-empty">${missing?'Add a leg to '+(i===2?'each strategy':titles[i])+' to see results.':stale?'Refresh the market feed.':'Choose a current contract with available IV.'}</p>`;
        controls.innerHTML=table.innerHTML=date.textContent='';
        return;
      }
      const scenario=draft.scenarios[i];
      const a=analyzeStrategy(legs,instrument.spot,1,instrument.iv||14.2,rate,now);
      scenario.days=Math.min(scenario.days,a.daysToExpiry);
      const target=x=>scenarioPayoff(legs,x,scenario.days,scenario.iv,1,rate,now);
      const terminal=x=>a.mixedExpiry?scenarioPayoff(legs,x,a.daysToExpiry,0,1,rate,now):expiryPayoff(legs,x,1);
      const config={a,position:{legs,scenario},instrument,target,terminal,prefix:'cmp'+i+'-',width:Math.max(340,box.clientWidth-32)};
      date.textContent=(a.mixedExpiry?'First expiry · ':'Expiry · ')+formatDate(a.analysisExpiry);
      const pl=target(scenario.spot);
      const metric=(label,value,cls='')=>`<div><small>${label}</small><strong class="${cls}">${value}</strong></div>`;
      output.innerHTML=`<div class="cmp-metrics">
        ${metric('Max profit',money(a.maxProfit),'positive')}${metric('Max loss',money(a.maxLoss),'negative')}
        ${metric(a.netPremium>=0?'Net credit':'Net debit',money(Math.abs(a.netPremium)))}
        ${metric('Target P&L',money(pl,true,2),pl<0?'negative':'positive')}</div>
        ${chart(a,config)}`;
      bind(output,config);
      const field=(key,label,min,max,step)=>`<label>${label}
        <input data-scenario-key="${key}" type="number" min="${min}" max="${max}" step="any" required value="${scenario[key]}">
        <input aria-label="${titles[i]} ${label}" data-slide="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${scenario[key]}"></label>`;
      if(controls.children.length){
        const days=controls.querySelector('[data-scenario-key="days"]');
        const slider=controls.querySelector('[data-slide="days"]');
        days.max=slider.max=a.daysToExpiry;
        if(+days.value>a.daysToExpiry)days.value=a.daysToExpiry;
      }else{
        controls.innerHTML=`<div class="cmp-title"><h3>What if the market moves?</h3><button class="text-btn" data-clear>Reset</button></div>
          <div class="cmp-fields">${field('spot','Target price',Math.floor(instrument.spot*.5),Math.ceil(instrument.spot*1.5),1)}
          ${field('days','Days forward',0,a.daysToExpiry,'any')}${field('iv','IV shift (pts)',-10,30,.1)}</div>
          <button class="text-btn" data-sync>Apply scenario to all three</button>`;
      }
      table.innerHTML=`<details ${table.querySelector('details')?.open?'open':''}><summary>P&amp;L table · ${money(pl,true,2)} at target</summary>
      <table class="data-table"><thead><tr><th>Index</th><th>${a.mixedExpiry?'First expiry':'At expiry'}</th><th>Target date</th></tr></thead><tbody>
      ${[-3,-2,-1,0,1,2,3].map(move=>{
        const x=instrument.spot*(1+move/100);
        return `<tr><td>${num(x,2)} (${move}%)</td><td>${money(terminal(x),true,2)}</td><td>${money(target(x),true,2)}</td></tr>`;
      }).join('')}</tbody></table></details>`;
    });
  }

  function redraw(){
    const node=root();
    if(node)node.outerHTML=render(true);
  }
  async function replaceLeg(side,row,values){
    if(pending)return;
    const current=draft, market=instrument, client=context().client;
    const node=root();
    pending=true;
    node.querySelectorAll('input,select,button').forEach(el=>el.disabled=true);
    try{
      if(getDataMode()==='live'){
        const chain=await client.getChain(market.symbol,values.expiry);
        if(context().client!==client||current!==draft||!node.isConnected)return;
        setChain(chain);
      }
      const leg=makeLeg(market,values.expiry,values);
      current.sides[side][row]=leg;
    }catch(error){toast(error.message,true);}
    finally{pending=false;if(node.isConnected)redraw();}
  }

  document.addEventListener('change',event=>{
    const el=event.target;
    if(!el.closest('#comparison'))return;
    if(el.hasAttribute('data-cmp-index')){selected=el.value;redraw();return;}
    if(el.matches('input')&&!el.checkValidity()){toast('Enter a value within the displayed limits.',true);redraw();return;}
    if(el.dataset.scenarioKey)return;
    const field=el.dataset.key;
    if(!field)return;
    const side=+el.closest('[data-side]').dataset.side,row=+el.closest('[data-row]').dataset.row;
    const leg=draft.sides[side][row];
    if(['expiry','strike','type'].includes(field)){
      const values={side:leg.side,lots:leg.lots,type:leg.type,expiry:leg.expiry,strike:leg.strike};
      values[field]=field==='strike'?+el.value:el.value;
      const strikes=getStrikeOptions(instrument.symbol,values.expiry,values.type);
      if(!strikes.includes(values.strike)&&strikes.length){
        values.strike=strikes.reduce((best,k)=>Math.abs(k-leg.strike)<Math.abs(best-leg.strike)?k:best);
        toast('Using the closest listed strike, '+num(values.strike)+'.');
      }
      replaceLeg(side,row,values);
    }else if(field==='side'){leg.side=el.value;update();}
    else {
      el.closest('[data-row]').querySelector('small').textContent=leg.quantityUnits+' units · '+(leg.entryPriceSource==='manual'?'Manual':getDataMode()==='live'?'Quoted':'Model');
      update();
    }
  });
  document.addEventListener('input',event=>{
    const el=event.target;
    if(!el.matches('#comparison input')||!el.checkValidity())return;
    const key=el.dataset.slide||el.dataset.scenarioKey;
    if(key){
      const box=el.closest('[data-result]');
      draft.scenarios[+box.dataset.result][key]=+el.value;
      el.parentElement.querySelector(el.dataset.slide?'input[type=number]':'input[type=range]').value=el.dataset.slide?Math.min(+el.max,+Number(el.value).toFixed(4)):el.value;
    }else{
      const leg=draft.sides[+el.closest('[data-side]').dataset.side][+el.closest('[data-row]').dataset.row];
      if(el.dataset.key==='premium'){leg.premium=+el.value;leg.entryPriceSource='manual';}
      else {leg.lots=+el.value;leg.quantityUnits=leg.lots*leg.lotSize;}
    }
    update();
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('#comparison button');
    if(!button||pending)return;
    const side=button.closest('[data-side]');
    if(side){
      const i=+side.dataset.side,legs=draft.sides[i];
      if(button.hasAttribute('data-add'))replaceLeg(i,legs.length,{expiry:legs.at(-1)?.expiry||dates[0],type:i?'PE':'CE'});
      else {legs.splice(+button.closest('[data-row]').dataset.row,1);redraw();}
    }else{
      const i=+button.closest('[data-result]').dataset.result;
      if(button.hasAttribute('data-sync')){
        const scenario=draft.scenarios[i];
        const days=Math.min(scenario.days,...draft.sides.flat().map(l=>daysToExpiry(l.expiry,new Date().toISOString())));
        draft.scenarios=titles.map(()=>({...scenario,days}));
        if(days<scenario.days)toast('All three scenarios now use the earliest expiry.');
      }else draft.scenarios[i]=fresh();
      root().querySelectorAll('[data-controls]').forEach(el=>el.replaceChildren());
      button.blur();
      update();
    }
  });
  render.refresh=update;
  return render;
}
