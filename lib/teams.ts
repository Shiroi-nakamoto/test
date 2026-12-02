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

export function getAllTeams(): Team[] {
    const players = getAllPlayers()
    const teamMap = new Map<string, Player[]>()

    players.forEach(player => {
        // Ignore players without a team or with placeholders like "//"
        if (!player.TEAM || player.TEAM === '//' || player.TEAM === 'n/a' || player.TEAM === '') {
            return
        }

        if (!teamMap.has(player.TEAM)) {
            teamMap.set(player.TEAM, [])
        }
        teamMap.get(player.TEAM)?.push(player)
    })

    const teams: Team[] = []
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

            teams.push({
                name,
                players,
                logoUrl: `/team/${name.toLowerCase().replace(/\s+/g, '_')}.png`,
                region: computeTeamRegion(players),
                tier: highestTier || 'C',
            })
        }
    })

    return teams.sort((a, b) => a.name.localeCompare(b.name))
}

export function getTeamsByRegion(teams: Team[], region: string): Team[] {
    if (!region || region.toUpperCase() === 'ALL') return teams
    return teams.filter(t => t.region === region.toUpperCase() || (region.toUpperCase() === 'APAC' && t.region === 'CN'))
}

export function getTeamFromTags(tags: string[], minMatches: number = 1): string | null {
    const teams = getAllTeams()
    const cleanedTags = tags.map(t => t.toUpperCase().replace('#', '').trim())

    for (const team of teams) {
        if (team.name === '?' || team.name.toLowerCase() === 'unknown') continue;

        const teamTags = team.players
            .map(p => p.TAG.toUpperCase().replace('#', '').trim())
            .filter(tag => tag !== '')

        // Count how many of the provided tags belong to this team
        const matchCount = cleanedTags.filter(tag => tag !== '' && teamTags.includes(tag)).length
        if (matchCount >= minMatches) {
            return team.name
        }
    }

    return null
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
