const { createClient } = require('@supabase/supabase-js')
const dotenv = require('dotenv')
const path = require('path')

dotenv.config({ path: path.join(__dirname, '../.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function getUniqueMapsFromDATABS() {
    console.time('fetch')
    // We select 5000 rows without order to see what maps are in DATABS
    const { data: matches, error } = await supabase
      .from('DATABS')
      .select('map, map_id, mode')
      .limit(5000)
    console.timeEnd('fetch')

    if (error) {
        console.error('Error:', error)
        return
    }

    const mapSet = new Set()
    const maps = []

    matches?.forEach((match) => {
      const key = `${match.map_id}-${match.map}`
      if (!mapSet.has(key) && match.map && match.map_id) {
        mapSet.add(key)
        maps.push({
          id: parseInt(match.map_id, 10),
          name: match.map,
          mode: match.mode || 'Unknown'
        })
      }
    })

    console.log(`Unique maps in DATABS sample: ${maps.length}`)
    console.log(JSON.stringify(maps.sort((a,b) => a.name.localeCompare(b.name)), null, 2))
}

getUniqueMapsFromDATABS()

// update v1.1
