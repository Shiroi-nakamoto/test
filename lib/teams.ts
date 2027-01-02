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

// Mapa exacto de logos disponibles en /public/team/ (slug normalizado -> nombre real de archivo)
// Evita peticiones 404 en consola para equipos sin logo y respeta mayúsculas/espacios en Linux/Vercel.
const TEAM_LOGO_FILES: Record<string, string> = {
    '0ping': '0ping.png',
    'abc': 'abc.png',
    'ace_xero': 'ace_xero.png',
    'al': 'al.png',
    'amn': 'amn.png',
    'axis': 'AXIS.png',
    'axr': 'axr.png',
    'bc_eu': 'bc EU.png',
    'bgt': 'bgt.png',
    'bh': 'bh.png',
    'bhg': 'bhg.png',
    'big': 'big.png',
    'big_chal': 'big_chal.png',
    'bigs': 'bigs.png',
    'cgn': 'cgn.png',
    'cmm': 'cmm.png',
    'cne': 'cne.png',
    'cr': 'cr.png',
    'daycare': 'daycare.png',
    'dontfinxso': 'dontfinxso.png',
    'elevate': 'elevate.png',
    'eno': 'eno.png',
    'er': 'er.png',
    'eternal': 'eternal.png',
    'fa_homeless': 'fa_homeless.png',
    'fennel': 'fennel.png',
    'fg': 'fg.png',
    'fl': 'fl.png',
    'fnrs': 'FNRS.png',
    'frenzy': 'FRENZY.png',
    'fut': 'fut.png',
    'fut_aca': 'fut_aca.png',
    'fz': 'fz.png',
    'hmb': 'hmb.png',
    'hmble': 'hmble.png',
    'igm': 'IGM.png',
    'ins': 'ins.png',
    'kaio': 'kaio.png',
    'kbp': 'kbp.png',
    'kds': 'kds.png',
    'kebap': 'kebap.png',
    'kozaki': 'KOZAKI.png',
    'kru': 'kru.png',
    'legacy': 'legacy.png',
    'lev': 'lev.png',
    'loud': 'loud.png',
    'mad': 'mad.png',
    'metiz': 'METIZ.png',
    'mtz': 'mtz.png',
    'mzp': 'mzp.png',
    'navi': 'navi.png',
    'nhg': 'nhg.png',
    'ninguem': 'ninguem.png',
    'nns': 'nns.png',
    'novo': 'novo.png',
    'ns_na': 'ns_na.png',
    'ns_sa': 'ns_sa.png',
    'ocx': 'OCX.png',
    'olimpo': 'olimpo.png',
    'rcf': 'rcf.png',
    'red': 'red.png',
    'reject': 'REJECT.png',
    'rev_eu': 'REV EU.png',
    'rival': 'RIVAL.png',
    'rlm': 'rlm.png',
    'rlm_aca': 'rlm aca.png',
    'rntx': 'rntx.png',
    'sk': 'sk.png',
    'skc': 'skc.png',
    'skc_ea': 'skc_ea.png',
    'skc_sa': 'skc_sa.png',
    'sks': 'sks.png',
    'sn_fa': 'SN_FA.png',
    'sol': 'sol.png',
    'ssg': 'ssg.png',
    'stmn': 'stmn.png',
    'sup': 'sup.png',
    'sxs': 'sxs.png',
    'te': 'te.png',
    'th': 'th.png',
    'tlf': 'tlf.png',
    'trb': 'trb.png',
    'tribe': 'tribe.png',
    'ttm': 'ttm.png',
    'vatic': 'vatic.png',
    'vic_day': 'vic day.png',
    'vl': 'vl.png',
    'vtc': 'vtc.png',
    'wc': 'wc.png',
    'wildcard': 'wc.png',
    'wwl': 'wwl.png',
    'zenith': 'ZENITH.png',
    'zeta': 'zeta.png',
    'zoos': 'zoos.png',
};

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
                logoUrl: getTeamLogoUrl(name),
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
    const filename = TEAM_LOGO_FILES[snake];
    if (!filename) return '/team/default.png';
    return `/team/${encodeURIComponent(filename)}`;
}

// update v1.1
