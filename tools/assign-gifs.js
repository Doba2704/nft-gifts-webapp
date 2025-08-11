import { readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const dbPath = join(__dirname, '../data/db.json')
const linesPath = join(__dirname, '../data/gif_urls.txt')

const db = JSON.parse(readFileSync(dbPath,'utf-8'))
const lines = readFileSync(linesPath,'utf-8').split(/\r?\n/).filter(Boolean)

if (lines.length < db.nfts.length) {
  console.error(`❌ У data/gif_urls.txt лише ${lines.length} рядків, потрібно ${db.nfts.length}.`)
  process.exit(1)
}
for (let i=0; i<db.nfts.length; i++){ db.nfts[i].gif_url = lines[i] }
writeFileSync(dbPath, JSON.stringify(db,null,2), 'utf-8')
console.log(`✅ Підставлено ${db.nfts.length} GIF-посилань у data/db.json`)
