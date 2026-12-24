(function(){
var TABS=[['plan','Plan'],['reports','Reports'],['appearance','Appearance'],['data','Data & backup']];
var cur='plan';
var lastCtx=null;
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
function initials(label){var p=String(label||'').replace(/&/g,' ').trim().split(/\s+/).filter(Boolean);if(!p.length)return'ST';if(p.length===1)return p[0].slice(0,2).toUpperCase();return(p[0][0]+p[1][0]).toUpperCase()}
function titleOf(k){var t=TABS.find(function(x){return x[0]===k});return t?t[1]:'Settings'}
function heroMeta(k,S,LANGS){
  if(!S||!S.members||!S.members[0])return{fallback:true,crumb:'Wealth Management',section:'Settings',desc:'Manage plan horizon, report columns, appearance, and backups.'};
  var title=titleOf(k),bits=[];
  if(k==='plan'){
    var st=Number(S.start)||0,en=Number(S.end)||0,age=Number(S.members[0].age)||0;
    if(st&&en&&en>=st){
      var span=en-st+1;
      bits.push(st+'\u2013'+en,span+(span===1?' yr':' yrs'),'Age '+age+'\u2013'+(age+en-st));
    }
  }else if(k==='reports'){
    bits.push('Column visibility','Table & print defaults');
  }else if(k==='appearance'){
    var lang='';
    if(Array.isArray(LANGS)){var found=LANGS.find(function(l){return l&&l[0]===S.lang});if(found&&found[1])lang=String(found[1])}
    if(lang)bits.push(lang);
    var th=String(S.theme||'system');
    bits.push('Theme: '+th.charAt(0).toUpperCase()+th.slice(1));
  }else if(k==='data'){
    bits.push('Snapshots','Export & import','Reset');
  }
  return{fallback:false,eyebrow:'Workspace settings',title:title,ini:initials(title),sub:bits.join(' \u00b7 ')};
}
function heroHTML(k,S,LANGS){
  var m=heroMeta(k,S,LANGS);
  if(m.fallback){
    return'<header class="dz-hero vrs-hero" aria-label="Settings"><div class="dz-hl"><div class="dz-bc" role="navigation" aria-label="Breadcrumb"><span>'+esc(m.crumb)+'</span><span aria-hidden="true">\u2022</span><span>'+esc(m.section)+'</span></div><p class="vrs-fb-p">'+esc(m.desc)+'</p></div></header>';
  }
  return'<header class="dz-hero vrs-hero" aria-label="'+esc(m.eyebrow)+' \u2014 '+esc(m.title)+'"><div class="dz-hl"><div class="dz-who"><span class="fhp-av sm" data-vrs-av aria-hidden="true">'+esc(m.ini)+'</span><div class="fhp-ht"><span class="fhp-eb" data-vrs-eb>'+esc(m.eyebrow)+'</span><div class="dz-nr"><h2 class="fhp-nm sm" data-vrs-title>'+esc(m.title)+'</h2>'+(m.sub?'<span class="fhp-sub" data-vrs-sub>'+esc(m.sub)+'</span>':'<span class="fhp-sub" data-vrs-sub hidden></span>')+'</div></div></div></div></header>';
}
function syncHero(k){
  if(typeof document==='undefined'||!lastCtx)return;
  var el=document.querySelector('.dz-hero.vrs-hero');
  if(!el)return;
  var m=heroMeta(k,lastCtx.state,lastCtx.languages);
  if(m.fallback)return;
  el.setAttribute('aria-label',m.eyebrow+' \u2014 '+m.title);
  var av=el.querySelector('[data-vrs-av]'),ti=el.querySelector('[data-vrs-title]'),su=el.querySelector('[data-vrs-sub]');
  if(av)av.textContent=m.ini;
  if(ti)ti.textContent=m.title;
  if(su){su.textContent=m.sub;su.hidden=!m.sub}
}
function settings(ctx){const S=ctx.state,LANGS=ctx.languages,family=ctx.family,reportColumns=ctx.reportColumns,snapshots=ctx.snapshots,colourTheme=ctx.colourTheme,appearance=ctx.appearance;const n=(id,l,v,ex='')=>`<div><label for="${id}">${l}</label><input id="${id}" type="number" value="${v}" ${ex}></div>`;
if(!TABS.some(t=>t[0]===cur))cur='plan';
lastCtx={state:S,languages:LANGS};
const panel=(k,h)=>`<div class="vrs-pnl" id="stp-${k}" ${k===cur?'':'hidden'}>${h}</div>`;
const plan=`${family}
<div class="card"><h2>General assumptions</h2><div class="r">${n('st','Starting year',S.start)}${n('en','End year',S.end)}</div><p class="mu">Forecast covers ${S.end-S.start+1} years: ${S.start}–${S.end}, your age ${S.members[0].age} to ${S.members[0].age+S.end-S.start}. The end year can be at most 60 years after the start, and your age cannot pass 100.</p>
</div>`;
const reports=`${reportColumns()}`;
const look=`<div class="card"><h2>Appearance</h2><div class="r"><div><label for="lsel">Language</label><select id="lsel">${LANGS.map(l=>`<option value="${l[0]}" ${l[0]===S.lang?'selected':''}>${l[1]}</option>`).join('')}</select></div></div>
${window.apUI?window.apUI():`<div class="sub2">Colour theme</div>${colourTheme()}
${appearance()}`}</div>`;
const data=`${snapshots()}${window.VRDatabaseBackups?window.VRDatabaseBackups.render():''}<div class="card"><h2>Backup</h2><p class="mu">Export a copy of your data to a file, or import one you saved earlier.</p><div class="acts"><button id="ex">Export backup</button><button id="im">Import backup</button></div></div>
<div class="card vrs-dz"><h2>Danger zone</h2><p class="mu">These actions replace or erase your data. Export a backup first.</p><div class="acts"><button class="d" id="rs">Reset to sample data</button><button class="d" id="clr">Clear all data</button></div><div id="se" class="er" role="alert"></div></div>`;
return`${heroHTML(cur,S,LANGS)}<div class="vrs-wrap">${panel('plan',plan)}${panel('reports',reports)}${panel('appearance',look)}${panel('data',data)}</div>`}
function show(k){if(!TABS.some(t=>t[0]===k))return false;cur=k;
if(typeof document!=='undefined'){document.querySelectorAll('.vrs-pnl').forEach(function(p){p.hidden=p.id!=='stp-'+k});syncHero(k)}
return true}
function getTab(){return cur}
window.VRSettings={render:settings,show:show,getTab:getTab};
})();
