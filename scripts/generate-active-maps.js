const fs = require('fs')
const path = require('path')

const inputPath = path.join(__dirname, '../data/maps.json')
const outputPath = path.join(__dirname, '../data/active_maps.json')

const competitiveModes = ['BOUNTY', 'GEM-GRAB', 'HEIST', 'BRAWL-BALL', 'HOT-ZONE', 'KNOCKOUT', 'WIPEOUT']

const modeMapping = {
  'BOUNTY': 'bounty',
  'KNOCKOUT': 'knockout',
  'HEIST': 'heist',
  'GEM-GRAB': 'gemGrab',
  'BRAWL-BALL': 'brawlBall',
  'HOT-ZONE': 'hotZone',
  'WIPEOUT': 'wipeout'
}

const nameOverrides = {
  'Belles-Rock': "Belle's Rock",
  'Dont-turn-around': "Don't turn around"
}

try {
  const raw = fs.readFileSync(inputPath, 'utf8')
  const json = JSON.parse(raw)

  const activeMaps = json.list
    .filter(m => !m.disabled && competitiveModes.includes(m.gameMode.name.toUpperCase()))
    .map(m => {
      // Resolve name
      let dbName = nameOverrides[m.name] || m.name.replace(/-/g, ' ')
      
      // Resolve mode
      const rawMode = m.gameMode.name.toUpperCase()
      const dbMode = modeMapping[rawMode] || rawMode.toLowerCase()

      return {
        id: m.id,
        name: dbName,
        mode: dbMode,
        imageUrl: m.imageUrl || `https://cdn.brawlify.com/maps/regular/${m.id}.png`
      }
    })

  // Sort by name
  activeMaps.sort((a, b) => a.name.localeCompare(b.name))

  fs.writeFileSync(outputPath, JSON.stringify(activeMaps, null, 2), 'utf8')
  console.log(`✅ Successfully generated ${activeMaps.length} DB-compatible active maps in ${outputPath}`)
} catch (error) {
  console.error('Error generating active maps:', error)
  process.exit(1)
}

// update v1.1
