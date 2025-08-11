// Setup
const tg = window.Telegram?.WebApp; if (tg){ tg.expand(); tg.setBackgroundColor('#0b0d12') }
const socket = io(); const $=s=>document.querySelector(s); const $$=s=>Array.from(document.querySelectorAll(s))
const params = new URLSearchParams(location.search); const REF = params.get('ref')||''; if (REF) fetch('/api/referral/hit?ref='+encodeURIComponent(REF), { method:'POST' })
let CLIENT_ID = localStorage.getItem('client_id'); if(!CLIENT_ID){ CLIENT_ID='u_'+Math.random().toString(36).slice(2,10); localStorage.setItem('client_id', CLIENT_ID) }

const feed=$('#feed'); function feedPush(t){ const d=document.createElement('div'); d.className='item'; d.textContent=t; feed.prepend(d) }

// State
let OWNED = new Set(JSON.parse(localStorage.getItem('owned')||'[]'))
let BALANCE = Number(localStorage.getItem('balance')||'0')
let LISTINGS=[]; let TOTAL=0; let PAGE=1,SIZE=24,SEARCH='',STYLE='',COLL='',SORT='new'
let FAV = new Set(JSON.parse(localStorage.getItem('fav')||'[]'))
let RECENT = JSON.parse(localStorage.getItem('recent')||'[]')

function save(){ localStorage.setItem('owned', JSON.stringify([...OWNED])); localStorage.setItem('balance', BALANCE.toString()); localStorage.setItem('fav', JSON.stringify([...FAV])); localStorage.setItem('recent', JSON.stringify(RECENT.slice(-50))) }
function setBalanceUi(){ $('#bal-top').textContent = BALANCE.toFixed(2) }
setBalanceUi()

// Tabs
const tabs = { market:$('#screen-market'), my:$('#screen-my'), sell:$('#screen-sell'), casino:$('#screen-casino'), admin:$('#screen-admin') }
function show(k){ Object.values(tabs).forEach(s=>s.classList.remove('visible')); tabs[k].classList.add('visible'); $$('.tab').forEach(b=>b.classList.remove('active')); document.querySelector('#tab-'+k).classList.add('active'); if(k==='market') renderMarket(); if(k==='my') renderMy(); if(k==='sell') renderSell(); if(k==='casino') renderCasino(); if(k==='admin') renderAdmin() }
$('#tab-market').onclick=()=>show('market'); $('#tab-my').onclick=()=>show('my'); $('#tab-sell').onclick=()=>show('sell'); $('#tab-casino').onclick=()=>show('casino'); $('#tab-admin').onclick=()=>show('admin')

// Collections & chips
async function loadCollections(){ const r=await fetch('/api/collections'); const arr=await r.json(); const sel=$('#filter-collection'); sel.innerHTML='<option value="">Всі колекції</option>'+arr.map(c=>`<option value="${c.name}">${c.name} (${c.count})</option>`).join(''); const chips=$('#chips'); chips.innerHTML=''; ['Kris','Susie','Ralsei','Spamton','Jevil','Queen'].forEach(ch=>{ const b=document.createElement('span'); b.className='chip'; b.textContent=ch; b.onclick=()=>{ SEARCH=ch; PAGE=1; renderMarket() }; chips.appendChild(b) }) }
loadCollections()

async function fetchNFTs(){ const u=`/api/nfts?q=${encodeURIComponent(SEARCH)}&style=${encodeURIComponent(STYLE)}&collection=${encodeURIComponent(COLL)}&sort=${encodeURIComponent(SORT)}&offset=${(PAGE-1)*SIZE}&limit=${SIZE}`; const r=await fetch(u); const d=await r.json(); TOTAL=d.total; return d.items }
async function fetchAll(){ const r=await fetch('/api/nfts?limit=3000'); return (await r.json()).items }
async function fetchListings(){ const r=await fetch('/api/listings'); return await r.json() }
async function fetchComments(id){ const r=await fetch('/api/nfts/'+id+'/comments'); return await r.json() }

function card(n, buyLabel='Buy'){
  RECENT.push(n.id); save()
  const d=document.createElement('div'); d.className='card'; d.innerHTML=`
    <div class='gif'><img src='${n.gif_url}' alt='${n.id}' onerror="this.src='/assets/placeholder.gif'"/></div>
    <div class='title'>${n.id} — ${n.collection}${n.character?(' · '+n.character):''} <span class="fav">${FAV.has(n.id)?'★':'☆'}</span></div>
    <div class='meta'>${n.symbol_rarity}/${n.background_rarity} · style: ${n.style} <span class="like">♥ ${n.likes||0}</span> <span class="report" style="margin-left:8px; cursor:pointer">Report</span></div>
    <div class='row'><div class='price'>$ ${n.price}</div><button class='btn'>${buyLabel}</button></div>
    <div class='comments'></div>`
  d.querySelector('.like').onclick = async ()=>{ const r = await fetch('/api/nfts/'+n.id+'/like', { method:'POST', headers:{'x-client-id': CLIENT_ID} }); const j=await r.json(); if(j.likes!=null) d.querySelector('.like').textContent='♥ '+j.likes; feedPush('👍 Like '+n.id) }
  d.querySelector('.report').onclick = async ()=>{ const reason = prompt('Чому скарга на цей NFT?'); if(!reason) return; await fetch('/api/nfts/'+n.id+'/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason})}); alert('Дякую! Репорт відправлено.') }
  d.querySelector('.fav').onclick = ()=>{ if (FAV.has(n.id)) FAV.delete(n.id); else FAV.add(n.id); save(); d.querySelector('.fav').textContent = FAV.has(n.id)?'★':'☆' }
  // load last comments
  fetchComments(n.id).then(cs=>{ const box=d.querySelector('.comments'); box.innerHTML = cs.map(c=>`<div>💬 ${c.text}</div>`).join(''); const add=document.createElement('div'); add.innerHTML='<input placeholder="Коментар..." style="width:70%" /> <button class="btn ghost" style="padding:6px 8px">Send</button>'; box.appendChild(add); const input=add.querySelector('input'); add.querySelector('button').onclick = async ()=>{ if(!input.value.trim()) return; await fetch('/api/nfts/'+n.id+'/comment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:input.value.trim()})}); input.value=''; fetchComments(n.id).then(cs2=> box.innerHTML = cs2.map(c=>`<div>💬 ${c.text}</div>`).join('')) } })
  return d
}

async function renderMarket(){ const grid=$('#grid'); grid.innerHTML='Завантаження...'; const items=await fetchNFTs(); grid.innerHTML=''; items.forEach(n=>{ const d=card(n,'Buy'); d.querySelector('.btn').onclick=()=>buy(n); grid.appendChild(d) }); const tp=Math.max(1,Math.ceil(TOTAL/SIZE)); $('#page-label').textContent=`${PAGE} / ${tp}`; $('#prev').onclick=()=>{ if(PAGE>1){PAGE--; renderMarket()} }; $('#next').onclick=()=>{ if(PAGE<tp){PAGE++; renderMarket()} } }
async function renderMy(){ const grid=$('#my-grid'); grid.innerHTML=''; const items=await fetchAll(); const favList = items.filter(n=>FAV.has(n.id)); if (favList.length){ const t=document.createElement('div'); t.textContent='★ Обране'; t.style.margin='8px 0'; grid.appendChild(t); favList.forEach(n=>{ const d=card(n,'List'); d.querySelector('.btn').onclick=()=>openListForm(n); grid.appendChild(d) }) } items.filter(n=>OWNED.has(n.id)).forEach(n=>{ const d=card(n,'List'); d.querySelector('.btn').onclick=()=>openListForm(n); grid.appendChild(d) }) }
async function renderSell(){ const grid=$('#sell-grid'); grid.innerHTML=''; LISTINGS=await fetchListings(); for(const l of LISTINGS){ const n={ id:l.nftId, price:l.price, gif_url:'/assets/placeholder.gif', symbol_rarity:'', background_rarity:'', style:'standard', likes:0 }; const d=card(n,'Buy listing'); d.querySelector('.btn').onclick=()=>buyListing(l); grid.appendChild(d) } }
function renderCasino(){ const sec=tabs.casino; sec.innerHTML = `<h2>Casino Upgrade</h2><div class='row'>Баланс: $ <b>${BALANCE.toFixed(2)}</b></div><div class='grid' id='casino-grid'></div>`; fetchAll().then(items=>{ const mine=items.filter(n=>OWNED.has(n.id)); const grid=$('#casino-grid'); mine.forEach(n=>{ const d=card(n,'Try $0.5'); d.querySelector('.btn').onclick=()=>tryUpgrade(n); grid.appendChild(d) }) }) }

// Admin
async function renderAdmin(){
  // Load reports
  const token=$('#adm-token').value.trim()
  if (token){ const r=await fetch('/api/admin/reports',{ headers:{'X-Admin-Token':token} }); if (r.ok){ const arr=await r.json(); $('#reports').innerHTML = arr.slice(-20).map(x=>`<div>⚠️ ${x.id}: ${x.reason}</div>`).join('') } }
}
$('#adm-broadcast').onclick = async ()=>{ const token=$('#adm-token').value.trim(); const text=prompt('Текст broadcast'); if(!text) return; const r=await fetch('/api/broadcast',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify({text})}); alert(r.ok?'OK':'Помилка '+r.status) }
$('#adm-freeze').onclick = async (e)=>{ const token=$('#adm-token').value.trim(); const freeze = confirm('Увімкнути freeze (торгівля зупиниться)? OK=Так / Cancel=Ні'); const r=await fetch('/api/admin/settings',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify({tradingFrozen:freeze})}); alert(r.ok?'OK':'Помилка'); }
$('#adm-export').onclick = async ()=>{ const token=$('#adm-token').value.trim(); const r=await fetch('/api/export',{ headers:{'X-Admin-Token':token} }); if(!r.ok) return alert('Помилка'); const data=await r.json(); const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='db-export.json'; a.click(); URL.revokeObjectURL(url) }
$('#n-create').onclick = async ()=>{ const token=$('#adm-token').value.trim(); const body={ id:$('#n-id').value||undefined, price:Number($('#n-price').value||'25'), gif_url:$('#n-gif').value||'/assets/placeholder.gif' }; const r=await fetch('/api/nfts',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify(body)}); const t=await r.text(); if(r.ok){ alert('Created'); renderMarket() } else alert('Error '+r.status+': '+t) }
$('#bulk-btn').onclick = async ()=>{ const token=$('#adm-token').value.trim(); let arr=[]; try{ arr=JSON.parse($('#bulk').value||'[]') }catch(e){ return alert('Невірний JSON') } const r=await fetch('/api/nfts/bulk',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify({items:arr})}); const j=await r.json(); alert('Додано: '+(j.added||0)); renderMarket() }
$('#bp-btn').onclick = async ()=>{ const token=$('#adm-token').value.trim(); const body={ collection:$('#bp-collection').value.trim(), op:$('#bp-op').value, value:Number($('#bp-value').value||'1') }; const r=await fetch('/api/admin/pricing/bulk',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify(body)}); const j=await r.json(); alert('Оновлено цін: '+(j.affected||0)); renderMarket() }
$('#air-btn').onclick = async ()=>{ const token=$('#adm-token').value.trim(); const code=$('#air-code').value.trim(); const qty=Number($('#air-qty').value||'1'); const collection=$('#air-coll').value.trim(); if(!code) return alert('Вкажи код'); const r=await fetch('/api/airdrop',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify({code,qty,collection})}); alert(r.ok?'OK':'Error') }
$('#drop-btn').onclick = async ()=>{ const token=$('#adm-token').value.trim(); const title=$('#drop-title').value.trim(); const goLiveAt = new Date($('#drop-time').value).getTime(); const collection=$('#drop-coll').value.trim(); if(!title||!goLiveAt) return alert('Вкажи назву і час'); const r=await fetch('/api/drops',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':token},body:JSON.stringify({title,goLiveAt,collection})}); alert(r.ok?'OK':'Error') }

// Actions
$('#topup').onclick = ()=>{ window.open('https://t.me/send?start=IVi8RiVMc8RT','_blank'); alert('Після оплати натисни OK (демо +$5)'); BALANCE += 5; save(); setBalanceUi() }
async function buy(n){ alert('Оплата через CryptoBot (демо)'); OWNED.add(n.id); save(); renderMarket(); renderMy() }
async function openListForm(n){ const price=prompt('Ціна $', n.price||25); if(!price) return; const r=await fetch('/api/listings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nftId:n.id,sellerId:CLIENT_ID,price:Number(price)})}); if(!r.ok){ const txt=await r.text(); return alert('Помилка: '+txt) } alert('Лістинг створено'); renderSell() }
async function buyListing(l){ alert(`Оплата лістингу ${l.id} (демо)`); const r=await fetch('/api/listings/'+l.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'buy',buyerId:CLIENT_ID})}); if(!r.ok){ const txt=await r.text(); return alert('Помилка: '+txt) } OWNED.add(l.nftId); save(); renderMarket(); renderSell(); renderMy() }
function tryUpgrade(n){ if(BALANCE<0.5) return alert('Недостатньо балансу'); BALANCE-=0.5; const win=Math.random()<0.01; if(win){ n.price=(n.price||0)+100; const ord=['common','rare','epic','legendary','mythic']; const i=Math.min(ord.indexOf(n.symbol_rarity)+1, ord.length-1); n.symbol_rarity=ord[i]; if(Math.random()<0.05){ n.style='gold'; n.price=Math.max(n.price,3500) } alert('🎉 Виграш!') } else alert('☹️ Не пощастило'); save(); setBalanceUi(); renderCasino() }

// Live
socket.on('nft:update', p=>{ feedPush('🆕 NFT update '+p.id); if(tabs.market.classList.contains('visible')) renderMarket(); if(tabs.my.classList.contains('visible')) renderMy() })
socket.on('nft:like', p=> feedPush('♥ '+p.id+' → '+p.likes) )
socket.on('nft:comment', p=> feedPush('💬 Comment on '+p.id) )
socket.on('listing:new', l=>{ feedPush('📈 New listing '+l.id); if(tabs.sell.classList.contains('visible')) renderSell() })
socket.on('listing:update', l=>{ feedPush('♻️ Listing update '+l.id); if(tabs.sell.classList.contains('visible')) renderSell() })
socket.on('broadcast', p=> feedPush('📣 '+(p.text||'')) )
socket.on('drop:new', d=> feedPush('🕒 Drop: '+d.title) )
socket.on('settings:update', s=> feedPush('⚙️ Settings changed') )

// Controls
$('#search').oninput = e=>{ SEARCH=e.target.value.trim(); PAGE=1; renderMarket() }
$('#filter-style').onchange = e=>{ STYLE=e.target.value; PAGE=1; renderMarket() }
$('#filter-collection').onchange = e=>{ COLL=e.target.value; PAGE=1; renderMarket() }
$('#sort').onchange = e=>{ SORT=e.target.value; PAGE=1; renderMarket() }

// Init
show('market')
