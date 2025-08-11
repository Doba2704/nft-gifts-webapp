import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { createServer } from 'http'
import { Server as IOServer } from 'socket.io'
import { db } from './store.js'
import { nanoid } from 'nanoid'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 8080
const ORIGIN = process.env.ORIGIN || `http://localhost:${PORT}`
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'change-me-strong-token'

await db.init()

const app = express()
const httpServer = createServer(app)
const io = new IOServer(httpServer, { cors: { origin: ORIGIN, methods: ['GET','POST','PATCH','PUT','DELETE'] } })

app.use(cors({ origin: '*' }))
app.use(express.json({ limit: '4mb' }))
app.use('/', express.static(join(__dirname, '../public')))

function requireAdmin(req, res, next){
  if (req.headers['x-admin-token'] !== ADMIN_TOKEN) return res.status(401).json({ error: 'unauthorized' })
  next()
}
function clientIdFrom(req){ return req.headers['x-client-id'] || req.ip }

// NFTs
app.get('/api/nfts', (req,res)=>{
  const { q='', style='', collection='', sort='new', offset='0', limit='48' } = req.query
  let items = db.data.nfts
  if (q) {
    const s = String(q).toLowerCase()
    items = items.filter(n =>
      n.id.toLowerCase().includes(s) ||
      (n.collection||'').toLowerCase().includes(s) ||
      (n.character||'').toLowerCase().includes(s) ||
      (n.style||'').toLowerCase().includes(s) ||
      n.symbol_rarity.includes(s) || n.background_rarity.includes(s))
  }
  if (style) items = items.filter(n => (n.style||'standard')===style)
  if (collection) items = items.filter(n => (n.collection||'')===collection)
  if (sort==='price_asc') items = items.slice().sort((a,b)=>(a.price||0)-(b.price||0))
  else if (sort==='price_desc') items = items.slice().sort((a,b)=>(b.price||0)-(a.price||0))
  else if (sort==='trending') items = items.slice().sort((a,b)=>(b.likes||0)-(a.likes||0))
  else items = items.slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))
  const off = Number(offset)||0
  const lim = Math.max(1, Math.min(200, Number(limit)||48))
  res.json({ total: items.length, items: items.slice(off, off+lim) })
})

app.get('/api/collections', (req,res)=>{
  const map = {}
  for (const n of db.data.nfts){ map[n.collection||'Other'] = (map[n.collection||'Other']||0)+1 }
  res.json(Object.entries(map).map(([name,count])=>({name,count})))
})

app.post('/api/nfts', requireAdmin, async (req,res)=>{
  const b = req.body || {}
  const id = b.id || `NFT-${db.data.nfts.length+1}`
  if (db.data.nfts.find(n=>n.id===id)) return res.status(400).json({ error: 'exists' })
  const nft = {
    id, model:b.model||1, variant:b.variant||1, collection:b.collection||'Core', character:b.character||'',
    symbol_rarity:b.symbol_rarity||'common', background_rarity:b.background_rarity||'common',
    style:b.style||'standard', supportsGold:true, supportsMystic:true, price:b.price||25, gif_url:b.gif_url||'/assets/placeholder.gif',
    ownerId: b.ownerId||null, featured: !!b.featured, createdAt: Date.now(), likes: 0
  }
  db.data.nfts.push(nft); await db.save(); io.emit('nft:update', { id, nft }); res.json(nft)
})
app.post('/api/nfts/bulk', requireAdmin, async (req,res)=>{
  const items = Array.isArray(req.body?.items) ? req.body.items : []
  let added=0
  for (const it of items){
    const id = it.id || `NFT-${db.data.nfts.length+1}`
    if (db.data.nfts.find(n=>n.id===id)) continue
    db.data.nfts.push({ id, model:it.model||1, variant:it.variant||1, collection:it.collection||'Core', character:it.character||'',
      symbol_rarity:it.symbol_rarity||'common', background_rarity:it.background_rarity||'common', style:it.style||'standard',
      supportsGold:true, supportsMystic:true, price:it.price||25, gif_url:it.gif_url||'/assets/placeholder.gif',
      ownerId:null, featured:!!it.featured, createdAt: Date.now(), likes:0 })
    added++
  }
  await db.save(); io.emit('nft:bulk', { count: added }); res.json({ added })
})
app.patch('/api/nfts/:id', requireAdmin, async (req,res)=>{
  const n = db.data.nfts.find(x=>x.id===req.params.id)
  if (!n) return res.status(404).json({ error: 'not found' })
  Object.assign(n, req.body); await db.save(); io.emit('nft:update', { id:n.id, nft:n }); res.json(n)
})
app.post('/api/nfts/:id/feature', requireAdmin, async (req,res)=>{
  const n = db.data.nfts.find(x=>x.id===req.params.id)
  if (!n) return res.status(404).json({ error:'not found' })
  n.featured = !n.featured; await db.save(); io.emit('nft:update', { id:n.id, nft:n }); res.json({ featured:n.featured })
})
app.post('/api/nfts/:id/like', async (req,res)=>{
  const id = req.params.id; const clientId = clientIdFrom(req)
  if (db.data.likes.find(l=>l.nftId===id && l.clientId===clientId)) return res.json({ ok:true, liked:true })
  db.data.likes.push({ nftId:id, clientId }); const n = db.data.nfts.find(x=>x.id===id); if (n){ n.likes=(n.likes||0)+1 }
  await db.save(); io.emit('nft:like', { id, likes:n?.likes||0 }); res.json({ ok:true, likes:n?.likes||0 })
})
app.post('/api/nfts/:id/report', async (req,res)=>{
  const id = req.params.id; const reason = (req.body?.reason||'').toString().slice(0,200)
  db.data.reports.push({ id, reason, ts: Date.now() }); await db.save(); res.json({ ok:true })
})
app.post('/api/nfts/:id/comment', async (req,res)=>{
  const id = req.params.id; const text = (req.body?.text||'').toString().slice(0,240)
  db.data.comments.push({ id, text, ts: Date.now() }); await db.save(); io.emit('nft:comment',{ id, text }); res.json({ ok:true })
})
app.get('/api/nfts/:id/comments', (req,res)=>{
  res.json(db.data.comments.filter(c=>c.id===req.params.id).slice(-50))
})

app.get('/api/trending', (req,res)=> res.json(db.data.nfts.slice().sort((a,b)=>(b.likes||0)-(a.likes||0)).slice(0,20)) )

// Admin settings
app.post('/api/admin/settings', requireAdmin, async (req,res)=>{
  const { tradingFrozen } = req.body || {}
  if (typeof tradingFrozen==='boolean') db.data.settings.tradingFrozen = tradingFrozen
  await db.save(); io.emit('settings:update', db.data.settings); res.json(db.data.settings)
})
app.post('/api/admin/pricing/bulk', requireAdmin, async (req,res)=>{
  const { collection='', op='mul', value=1 } = req.body || {}
  const items = db.data.nfts.filter(n=>!collection || n.collection===collection)
  if (op==='mul'){ for (const n of items) n.price = Math.max(1, Math.round((n.price||1)*Number(value))) }
  if (op==='add'){ for (const n of items) n.price = Math.max(1, Math.round((n.price||1)+Number(value))) }
  await db.save(); res.json({ affected: items.length })
})
app.get('/api/admin/reports', requireAdmin, (req,res)=> res.json(db.data.reports.slice(-200)) )
app.get('/api/export', requireAdmin, (req,res)=> res.json(db.data) )

// Listings with freeze check
app.get('/api/listings', (req,res)=> res.json(db.data.listings.filter(l=>l.active)) )
app.post('/api/listings', async (req,res)=>{
  if (db.data.settings.tradingFrozen) return res.status(423).json({ error:'trading frozen' })
  const { nftId, sellerId, price } = req.body
  const n = db.data.nfts.find(x=>x.id===nftId && (x.ownerId===sellerId || x.ownerId===null))
  if (!n) return res.status(400).json({ error: 'nft not owned' })
  const listing = { id:nanoid(8), nftId, sellerId, price:Number(price)||1, active:true, createdAt: Date.now(), bids:[] }
  db.data.listings.push(listing); await db.save(); io.emit('listing:new', listing); res.json(listing)
})
app.patch('/api/listings/:id', async (req,res)=>{
  if (db.data.settings.tradingFrozen) return res.status(423).json({ error:'trading frozen' })
  const l = db.data.listings.find(x=>x.id===req.params.id); if (!l) return res.status(404).json({ error:'not found' })
  const { action, buyerId } = req.body
  if (action==='cancel'){ l.active=false; await db.save(); io.emit('listing:update', l); return res.json(l) }
  if (action==='buy'){ if (!l.active) return res.status(400).json({ error:'inactive' }); const n=db.data.nfts.find(x=>x.id===l.nftId); if (!n) return res.status(400).json({ error:'nft missing' }); n.ownerId=buyerId; l.active=false; await db.save(); io.emit('listing:update', l); io.emit('nft:update',{ id:n.id, nft:n }); return res.json({ ok:true }) }
  res.status(400).json({ error:'bad action' })
})

// Referral & Airdrop & Drops (unchanged core)
app.post('/api/referral/hit', (req,res)=>{ const ref=(req.query.ref||'').toString().slice(0,24); if(!ref) return res.json({ok:true}); db.data.referrals[ref]=(db.data.referrals[ref]||0)+1; db.save(); res.json({ok:true, count:db.data.referrals[ref]}) })
app.get('/api/referral/leaderboard', (req,res)=>{ const arr=Object.entries(db.data.referrals).map(([ref,count])=>({ref,count})).sort((a,b)=>b.count-a.count).slice(0,20); res.json(arr) })
app.post('/api/airdrop', requireAdmin, async (req,res)=>{ const {code,qty=1,collection=''}=req.body; if(!code) return res.status(400).json({error:'code required'}); if(db.data.airdrops.find(a=>a.code===code)) return res.status(400).json({error:'exists'}); db.data.airdrops.push({code,qty:Number(qty)||1,collection}); await db.save(); res.json({ok:true}) })
app.post('/api/airdrop/redeem', async (req,res)=>{ const {code}=req.body||{}; const a=db.data.airdrops.find(x=>x.code===code); if(!a||a.qty<=0) return res.status(400).json({error:'invalid'}); const pool=db.data.nfts.filter(n=>!n.ownerId && (!a.collection || n.collection===a.collection)); if(!pool.length) return res.status(400).json({error:'no supply'}); const n=pool[Math.floor(Math.random()*pool.length)]; n.ownerId='airdrop'; a.qty-=1; await db.save(); io.emit('nft:update',{id:n.id,nft:n}); res.json({ok:true,nftId:n.id}) })
app.post('/api/drops', requireAdmin, async (req,res)=>{ const { title, goLiveAt, collection='' } = req.body; const drop={ id:nanoid(6), title, goLiveAt:Number(goLiveAt)||Date.now(), collection }; db.data.drops.push(drop); await db.save(); io.emit('drop:new', drop); res.json(drop) })
app.get('/api/drops', (req,res)=> res.json(db.data.drops) )

io.on('connection', s=> s.emit('hello', {t:Date.now()}) )

httpServer.listen(PORT, ()=> console.log('Server on http://localhost:'+PORT))
