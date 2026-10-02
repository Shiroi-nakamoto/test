const { createClient } = require('@supabase/supabase-js')
const dotenv = require('dotenv')
const path = require('path')

dotenv.config({ path: path.join(__dirname, '../.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Missing Supabase credentials in .env.local')
    process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function testMaps() {
    console.time('query_maps_DATABS')
    const { data: matches, error } = await supabase
      .from('DATABS')
      .select('map, map_id, mode')
      .order('date', { ascending: false })
      .limit(2000)
    console.timeEnd('query_maps_DATABS')

    if (error) {
        console.error('Error:', error)
        return
    }

    console.log(`Fetched ${matches?.length || 0} rows from DATABS`)

    const mapSet = new Set()
    const maps = []

    matches?.forEach((match) => {
      const key = `${match.map_id}-${match.map}`
      if (!mapSet.has(key) && match.map && match.map_id) {
        mapSet.add(key)
        maps.push({
          id: parseInt(match.map_id, 10),
          name: match.map,
          mode: match.mode || 'Unknown',
          imageUrl: ''
        })
      }
    })

    console.log(`Extracted ${maps.length} unique maps.`)
    console.log('Sample maps:', maps.slice(0, 5))
}

testMaps()

// update v1.1
