import sheetData from '@/data/sheet.json'

export interface Player {
    NAME: string;
    TAG: string;
    TIER: string;
    REGION: string;
    TEAM: string;
}

export interface Team {
    name: string;
    players: Player[];
    logoUrl?: string;
    region: string; // Región mayoritaria del equipo (ALL si no se puede determinar)
    tier?: string; // Highest tier of players in the team ('S', 'A', 'B', etc.)
}

export const REGIONS = ['ALL', 'EMEA', 'NA', 'SA', 'APAC'] as const;

export function getAllPlayers(): Player[] {
    return sheetData as Player[]
}

function computeTeamRegion(players: Player[]): string {
    const counts = new Map<string, number>()
    players.forEach(p => {
        const region = (p.REGION || '').trim().toUpperCase()
        if (!region) return
        counts.set(region, (counts.get(region) || 0) + 1)
    })

    let best = 'ALL'
    let bestCount = 0
    counts.forEach((count, region) => {
        if (count > bestCount) {
            best = region
            bestCount = count
        }
    })

    return best
}

let cachedTeams: Team[] | null = null
let cachedTagToTeam: Map<string, string> | null = null

export function getAllTeams(): Team[] {
    if (cachedTeams) return cachedTeams

    const players = getAllPlayers()
    const teamMap = new Map<string, Player[]>()

    players.forEach(player => {
        // Ignore players without a team or with placeholders like "?", "//", "n/a", "unknown"
        const rawTeam = (player.TEAM || '').trim()
        const lower = rawTeam.toLowerCase()
        if (!rawTeam || rawTeam === '//' || rawTeam === '?' || lower === 'n/a' || lower === 'unknown' || lower === 'ukn') {
            return
        }

        if (!teamMap.has(rawTeam)) {
            teamMap.set(rawTeam, [])
        }
        teamMap.get(rawTeam)?.push(player)
    })

    const teams: Team[] = []
    const tagMap = new Map<string, string>()

    teamMap.forEach((players, rawName) => {
        const name = rawName.trim()
        // Only include teams with at least 2 players as requested
        if (players.length >= 2) {
            let highestTier = ''
            for (const p of players) {
                const t = (p.TIER || '').trim().toUpperCase()
                if (t === 'S') { highestTier = 'S'; break; }
                if (t === 'A' && highestTier !== 'S') highestTier = 'A';
                else if (t === 'B' && !highestTier) highestTier = 'B';
                else if (t && !highestTier) highestTier = t;
            }

            for (const p of players) {
                const cleanTag = (p.TAG || '').toUpperCase().replace('#', '').trim()
                if (cleanTag) tagMap.set(cleanTag, name)
            }

            teams.push({
                name,
                players,
                logoUrl: `/team/${name.toLowerCase().replace(/\s+/g, '_')}.png`,
                region: computeTeamRegion(players),
                tier: highestTier || 'C',
            })
        }
    })

    cachedTeams = teams.sort((a, b) => a.name.localeCompare(b.name))
    cachedTagToTeam = tagMap
    return cachedTeams
}

export function getTeamsByRegion(teams: Team[], region: string): Team[] {
    if (!region || region.toUpperCase() === 'ALL') return teams
    return teams.filter(t => t.region === region.toUpperCase() || (region.toUpperCase() === 'APAC' && t.region === 'CN'))
}

export function getTeamFromTags(tags: string[], minMatches: number = 1): string | null {
    if (!cachedTagToTeam) getAllTeams()
    const tagMap = cachedTagToTeam!

    const counts = new Map<string, number>()
    let bestTeam: string | null = null
    let bestCount = 0

    for (const raw of tags) {
        const tag = (raw || '').toUpperCase().replace('#', '').trim()
        if (!tag) continue
        const team = tagMap.get(tag)
        if (!team) continue
        const next = (counts.get(team) || 0) + 1
        counts.set(team, next)
        if (next > bestCount) {
            bestCount = next
            bestTeam = team
        }
    }

    return bestCount >= minMatches ? bestTeam : null
}

export function getTeamLogoUrl(teamName?: string | null): string {
    if (!teamName || teamName.toLowerCase() === 'unknown' || teamName === '?' || teamName === 'UKN') {
        return '/team/default.png';
    }
    const clean = teamName.trim();
    const snake = clean.toLowerCase().replace(/[\s_]+/g, '_');
    return `/team/${snake}.png`;
}

// update v1.1
