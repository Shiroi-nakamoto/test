const { createClient } = require('@supabase/supabase-js')
const dotenv = require('dotenv')
const path = require('path')

dotenv.config({ path: path.join(__dirname, '../.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function listDbStats() {
    const { data: matches, error } = await supabase
      .from('DATABS')
      .select('map, mode')
      .limit(1000)

    if (error) {
        console.error('Error:', error)
        return
    }

    const uniqueModes = new Set()
    const uniqueMaps = new Set()
    matches.forEach(m => {
        if (m.mode) uniqueModes.add(m.mode)
        if (m.map) uniqueMaps.add(m.map)
    })

    console.log('Unique modes in DATABS (sample):', Array.from(uniqueModes))
    console.log('Unique maps in DATABS (sample, first 20):', Array.from(uniqueMaps).slice(0, 20))
}

listDbStats()

// update v1.1
