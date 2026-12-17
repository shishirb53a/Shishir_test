(function(){
var root=document.documentElement;
root.setAttribute('data-skin','enterprise');
/* Purge legacy persistent auth tokens from localStorage; sessions stay scoped to the active tab only. */
try{localStorage.removeItem('vr-sb-remember');localStorage.removeItem('vr-rm')}catch(e){}
var locked=true;
try{locked=sessionStorage.getItem('fs-auth')!=='1'}catch(e){locked=true}
if(locked){
  root.classList.add('lk');
  root.setAttribute('data-theme','light');
  if(root.style){root.style.backgroundColor='#f4f6f9';root.style.color='#0c1524';root.style.colorScheme='light'}
}else{
  if(root.classList&&root.classList.add)root.classList.add('vr-boot');
  var mode='';
  try{mode=localStorage.getItem('vr-theme-mode')||'';if(mode==='light'||mode==='dark')root.setAttribute('data-theme',mode)}catch(e){}
  if(root.style&&typeof root.style.setProperty==='function'){
    var AL={'default':'obsidian',ledger:'obsidian',boardroom:'obsidian',contrast:'obsidian',forest:'emerald',bank:'zurich',evergreen:'zurich',graphite:'platinum',mono:'platinum',minimal:'platinum'};
    var PAL={
      obsidian:[
        {bg:'#f4f6f9',card:'#ffffff',tx:'#0c1524',mu:'#4b586e',bd:'#dce3ec',hd:'#ffffff',hl:'#eef3fa',hl2:'#f8fafd',hv:'#f0f4fa',ok:'#0f766e',er:'#b91c1c'},
        {bg:'#090e18',card:'#111827',tx:'#f0f4fa',mu:'#96a4ba',bd:'#222e42',hd:'#0e1524',hl:'#182338',hl2:'#141d2e',hv:'#1a2438',ok:'#34d399',er:'#f87171'},
        ['#0b1b33','#16355c']
      ],
      emerald:[
        {bg:'#f3f7f5',card:'#ffffff',tx:'#0d1f18',mu:'#466055',bd:'#d7e3dd',hd:'#ffffff',hl:'#e9f4ef',hl2:'#f5faf7',hv:'#eef6f2',ok:'#0c6b4d',er:'#b91c1c'},
        {bg:'#08120e',card:'#101d17',tx:'#ebf5f0',mu:'#8faea0',bd:'#21362c',hd:'#0c1712',hl:'#152920',hl2:'#12221b',hv:'#182d23',ok:'#34d399',er:'#f87171'},
        ['#08271d','#114a37']
      ],
      zurich:[
        {bg:'#f6f4f0',card:'#fdfcfa',tx:'#1c1917',mu:'#57534e',bd:'#e4dfd6',hd:'#fdfcfa',hl:'#f4ece0',hl2:'#faf7f2',hv:'#f4f0e8',ok:'#15803d',er:'#b91c1c'},
        {bg:'#12100e',card:'#1b1815',tx:'#f5f2ec',mu:'#a8a095',bd:'#302a24',hd:'#161310',hl:'#262018',hl2:'#201c17',hv:'#27221c',ok:'#4ade80',er:'#f87171'},
        ['#231a10','#4a3519']
      ],
      meridian:[
        {bg:'#f5f7fb',card:'#ffffff',tx:'#0f172a',mu:'#475569',bd:'#dfe6f2',hd:'#ffffff',hl:'#ebf1fe',hl2:'#f7f9ff',hv:'#eff4fc',ok:'#0f766e',er:'#dc2626'},
        {bg:'#0a0f1c',card:'#121929',tx:'#f1f5f9',mu:'#94a3b8',bd:'#243047',hd:'#0e1424',hl:'#192542',hl2:'#141e36',hv:'#1b2640',ok:'#34d399',er:'#f87171'},
        ['#0f1f4d','#1d4ed8']
      ],
      platinum:[
        {bg:'#f3f4f6',card:'#ffffff',tx:'#111827',mu:'#4b5563',bd:'#dfe2e8',hd:'#ffffff',hl:'#eceef2',hl2:'#f8f9fa',hv:'#eff1f5',ok:'#15803d',er:'#b91c1c'},
        {bg:'#0c0e12',card:'#15181e',tx:'#f3f4f6',mu:'#9ca3af',bd:'#272c36',hd:'#111419',hl:'#1e222b',hl2:'#191c24',hv:'#202530',ok:'#4ade80',er:'#f87171'},
        ['#0f1217','#262c36']
      ],
      bordeaux:[
        {bg:'#f7f5f6',card:'#ffffff',tx:'#1c1318',mu:'#5c4b53',bd:'#e5dce0',hd:'#ffffff',hl:'#f6eaee',hl2:'#fbf6f8',hv:'#f5eef1',ok:'#0f766e',er:'#b91c1c'},
        {bg:'#130d10',card:'#1d1519',tx:'#f7f1f3',mu:'#b09ca5',bd:'#36262e',hd:'#181014',hl:'#2b1b22',hl2:'#23181d',hv:'#2c1e25',ok:'#34d399',er:'#f87171'},
        ['#2d0d18','#5e1730']
      ]
    };
    var rawPro='obsidian';
    try{rawPro=localStorage.getItem('vr-pro')||'obsidian'}catch(e){}
    var pro=PAL[AL[rawPro]||rawPro]?(AL[rawPro]||rawPro):'obsidian';
    root.setAttribute('data-pro-theme',pro);
    var isDark=mode==='dark'||(mode!=='light'&&typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);
    var pEntry=PAL[pro],tok=isDark?pEntry[1]:pEntry[0],k;
    for(k in tok){if(Object.prototype.hasOwnProperty.call(tok,k))root.style.setProperty('--'+k,tok[k])}
    root.style.setProperty('--lg1',pEntry[2][0]);
    root.style.setProperty('--lg2',pEntry[2][1]);
    root.style.setProperty('--vr-boot-bg',tok.bg);
    root.style.backgroundColor=tok.bg;
    root.style.color=tok.tx;
    root.style.colorScheme=isDark?'dark':'light';
  }
  if(typeof setTimeout==='function'){setTimeout(function(){if(root.classList&&root.classList.remove)root.classList.remove('vr-boot')},12000)}
}
})();

