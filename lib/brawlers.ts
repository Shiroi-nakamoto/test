// lib/brawlers.ts
import brawlersData from '@/data/brawlers.json'

export interface SimpleBrawler {
  id: number
  name: string
}

const ALL_BRAWLERS: SimpleBrawler[] = brawlersData.items
  .map(item => ({
    id: item.id,
    name: item.name
  }))
  .sort((a, b) => a.name.localeCompare(b.name))

const BRAWLER_BY_ID = new Map<number, SimpleBrawler>(
  ALL_BRAWLERS.map(b => [b.id, b])
)

export function getAllBrawlers(): SimpleBrawler[] {
  return ALL_BRAWLERS
}

export function getBrawlerById(id: number): SimpleBrawler | undefined {
  return BRAWLER_BY_ID.get(id)
}

// update v1.1
