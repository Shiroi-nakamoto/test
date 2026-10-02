
import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'

// Load .env.local
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
dotenv.config({ path: path.join(__dirname, '.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Load sheet data
const sheetData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sheet.json'), 'utf8'))
const validTags = new Set(sheetData.map((p: any) => p.TAG.toUpperCase().trim()).filter((t: string) => t !== ''))

async function debugRankings() {
    console.log('--- RANKINGS DEBUG ---')
    console.log('Total valid tags in sheet.json:', validTags.size)

    const { data: matches, error } = await supabase
        .from('DATABS')
        .select('*')
        .order('date', { ascending: false })
        .limit(100)

    if (error) {
        console.error('Database Error:', error)
        return
    }

    if (!matches || matches.length === 0) {
        console.log('No matches found in DATABS')
        return
    }

    console.log('Fetched', matches.length, 'matches from DATABS')

    let matchedPlayers = 0
    let totalPlayers = 0
    const matchTypeCounts: Record<string, number> = {}

    matches.forEach(match => {
        const tags = [
            match.team1_player1_tag, match.team1_player2_tag, match.team1_player3_tag,
            match.team2_player1_tag, match.team2_player2_tag, match.team2_player3_tag
        ].filter(t => t).map(t => t.toUpperCase().trim())

        totalPlayers += tags.length
        tags.forEach(tag => {
            if (validTags.has(tag)) matchedPlayers++
        })

        matchTypeCounts[match.type] = (matchTypeCounts[match.type] || 0) + 1
    })

    console.log('Match types found:', matchTypeCounts)
    console.log('Total player tags processed:', totalPlayers)
    console.log('Total tags that MATCH sheet.json:', matchedPlayers)

    if (matchedPlayers === 0) {
        console.log('\nSAMPLE TAGS FROM DB1 (First match):')
        const firstMatch = matches[0]
        const sampleTags = [
            firstMatch.team1_player1_tag, firstMatch.team1_player2_tag, firstMatch.team1_player3_tag,
            firstMatch.team2_player1_tag, firstMatch.team2_player2_tag, firstMatch.team2_player3_tag
        ]
        console.log(sampleTags)

        console.log('\nSAMPLE TAGS FROM SHEET.JSON (First 5):')
        console.log(Array.from(validTags).slice(0, 5))
    }
}

debugRankings()

// update v1.1
