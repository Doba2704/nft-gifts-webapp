import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const file = join(__dirname, '../data/db.json')
const adapter = new JSONFile(file)

export const db = {
  low: new Low(adapter, { users: [], listings: [], nfts: [], logs: [], likes: [], referrals:{}, airdrops: [], drops: [], reports: [], comments: [], settings: { tradingFrozen: false } }),
  async init(){ await this.low.read(); this.low.data ||= { users: [], listings: [], nfts: [], logs: [], likes: [], referrals:{}, airdrops: [], drops: [], reports: [], comments: [], settings: { tradingFrozen: false } }; await this.low.write() },
  get data(){ return this.low.data },
  async save(){ await this.low.write() }
}
