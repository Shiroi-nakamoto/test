// lib/brawlers.ts
import brawlersData from '@/data/brawlers.json'

export interface SimpleBrawler {
  id: number
  name: string
}

export function getAllBrawlers(): SimpleBrawler[] {
  return brawlersData.items
    .map(item => ({
      id: item.id,
      name: item.name
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function getBrawlerById(id: number): SimpleBrawler | undefined {
  return getAllBrawlers().find(b => b.id === id)
}

// update v1.1
