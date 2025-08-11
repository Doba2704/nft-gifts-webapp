import { writeFileSync, existsSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const dataDir = join(__dirname, '../data')
if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true })

const rarities = ['common','rare','epic','legendary','mythic']
const basePriceByRarity = { common:25, rare:60, epic:120, legendary:300, mythic:750 }
const deltarune = ["Kris","Susie","Ralsei","Lancer","Noelle","Berdly","Queen","Spamton","Jevil","Seam","Rouxls Kaard","Tasqe Manager","Swatch","Catti","Jockington"]

const nfts = []
let idCounter = 1
for (let model=1; model<=100; model++){
  for (let variant=1; variant<=30; variant++){
    const symbol = rarities[(model + variant) % 5]
    const bg = rarities[(model * variant) % 5]
    let price = basePriceByRarity[symbol]
    let collection = 'Core'
    let character = ''
    if (model <= 10) { collection = 'Deltarune'; character = deltarune[(model+variant)%deltarune.length]; price = Math.max(price,150) }
    nfts.push({
      id: `NFT-${idCounter}`,
      model, variant, collection, character,
      symbol_rarity: symbol, background_rarity: bg,
      style: 'standard', supportsGold: true, supportsMystic: true,
      price, gif_url: '/assets/placeholder.gif',
      ownerId: null, featured: false, createdAt: Date.now(), likes: 0
    })
    idCounter++
  }
}

const db = { 
  users: [], listings: [], nfts, logs: [{ ts: Date.now(), msg: 'seed done', total: nfts.length }],
  likes: [], referrals: {}, airdrops: [], drops: [], reports: [], comments: [], settings: { tradingFrozen: false }
}
writeFileSync(join(dataDir,'db.json'), JSON.stringify(db,null,2), 'utf-8')
console.log('Seeded:', nfts.length)
