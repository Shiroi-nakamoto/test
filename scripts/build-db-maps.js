const { createClient } = require('@supabase/supabase-js')
const dotenv = require('dotenv')
const path = require('path')
const fs = require('fs')

dotenv.config({ path: path.join(__dirname, '../.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function buildDbMaps() {
    console.log('Fetching unique maps from DATABS...')
    const matches = [];
    let page = 0;
    let hasMore = true;
    const PAGE_SIZE = 10000;

    while (hasMore) {
        const { data: batch, error } = await supabase
          .from('DATABS')
          .select('map, map_id, mode')
          .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

        if (error) {
            console.error('Error fetching from DATABS:', error);
            return;
        }

        matches.push(...(batch || []));
        hasMore = batch && batch.length === PAGE_SIZE;
        page++;
    }

    console.log(`Retrieved ${matches.length} matches. Processing maps...`)

    // Load maps.json to resolve image URLs
    let mapsJson = { list: [] }
    try {
        const raw = fs.readFileSync(path.join(__dirname, '../data/maps.json'), 'utf8')
        mapsJson = JSON.parse(raw)
    } catch (e) {
        console.warn('Could not read data/maps.json, image URLs might be defaults')
    }

    // Index maps by ID and by normalized name for matching
    const mapsById = new Map()
    const mapsByName = new Map()
    
    mapsJson.list.forEach(m => {
        mapsById.set(m.id.toString(), m)
        // Normalize name: lowercase, remove special characters and hyphens/spaces
        const normName = m.name.toLowerCase().replace(/[^a-z0-9]/g, '')
        mapsByName.set(normName, m)
    })

    const mapSet = new Set()
    const activeMaps = []

    matches.forEach(match => {
      if (!match.map || !match.map_id) return
      
      const key = `${match.map_id}-${match.map}`
      if (mapSet.has(key)) return
      mapSet.add(key)

      const dbMapId = match.map_id.toString()
      const dbMapName = match.map
      const dbMode = match.mode || 'Unknown'

      // Try to find image and metadata in maps.json
      let matchedMap = mapsById.get(dbMapId)
      if (!matchedMap) {
          const normDbName = dbMapName.toLowerCase().replace(/[^a-z0-9]/g, '')
          matchedMap = mapsByName.get(normDbName)
      }

      const imageUrl = matchedMap?.imageUrl || `https://cdn.brawlify.com/maps/regular/${dbMapId}.png`

      activeMaps.push({
        id: parseInt(dbMapId, 10),
        name: dbMapName,
        mode: dbMode,
        imageUrl: imageUrl
      })
    })

    // Sort by name
    activeMaps.sort((a, b) => a.name.localeCompare(b.name))

    const outputPath = path.join(__dirname, '../data/active_maps.json')
    fs.writeFileSync(outputPath, JSON.stringify(activeMaps, null, 2), 'utf8')
    console.log(`✅ Generated ${activeMaps.length} active maps from DB data in ${outputPath}`)
    console.log('Sample maps:', activeMaps.slice(0, 5))
}

buildDbMaps()

// update v1.1
