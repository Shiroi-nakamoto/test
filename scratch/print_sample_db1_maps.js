const { createClient } = require('@supabase/supabase-js')
const dotenv = require('dotenv')
const path = require('path')

dotenv.config({ path: path.join(__dirname, '../.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function printSampleMaps() {
    const { data: matches, error } = await supabase
      .from('DATABS')
      .select('map, map_id, mode')
      .limit(10)

    if (error) {
        console.error('Error:', error)
        return
    }

    console.log('Sample matches from DATABS:')
    console.log(JSON.stringify(matches, null, 2))
}

printSampleMaps()

// update v1.1
