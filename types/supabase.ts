export interface Database {
  public: {
    Tables: {
      matches: {
        Row: {
          id: string
          created_at: string
          match_id: string
          region: string
          mode: string
          map: string
          duration: number
          date: string
          player_count: number
        }
      }
      players: {
        Row: {
          id: string
          match_id: string
          brawler_id: number
          brawler_name: string
          player_tag: string
          team: number
          is_winner: boolean
          trophies: number
          power_level: number
          star_powers: number[]
          gadgets: number[]
          kills: number
          deaths: number
          damage: number
          healing: number
        }
      }
      brawlers: {
        Row: {
          id: number
          name: string
          rarity: string
          class: string
          health: number
          attack: number
          defense: number
          utility: number
          added_at: string
        }
      }
    }
  }
}

// update v1.1
