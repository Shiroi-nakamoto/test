const { createClient } = require('@supabase/supabase-js')
const dotenv = require('dotenv')
const path = require('path')

dotenv.config({ path: path.join(__dirname, '../.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(supabaseUrl, supabaseAnonKey)

async function test() {
    console.log('Testing query patterns...')

    // Test 1: Simple select with limit 10
    console.time('1. limit 10 (no order)')
    const { data: d1, error: e1 } = await supabase.from('DATABS').select('map, map_id, mode').limit(10)
    console.timeEnd('1. limit 10 (no order)')
    if (e1) console.error('Error 1:', e1)

    // Test 2: Select with limit 2000 (no order)
    console.time('2. limit 2000 (no order)')
    const { data: d2, error: e2 } = await supabase.from('DATABS').select('map, map_id, mode').limit(2000)
    console.timeEnd('2. limit 2000 (no order)')
    if (e2) console.error('Error 2:', e2)

    // Test 3: Select with limit 2000 (with order)
    console.time('3. limit 2000 (order by date desc)')
    const { data: d3, error: e3 } = await supabase.from('DATABS').select('map, map_id, mode').order('date', { ascending: false }).limit(2000)
    console.timeEnd('3. limit 2000 (order by date desc)')
    if (e3) console.error('Error 3:', e3)

    // Test 4: Count DATABS rows
    console.time('4. count rows')
    const { count, error: e4 } = await supabase.from('DATABS').select('*', { count: 'exact', head: true })
    console.timeEnd('4. count rows')
    if (e4) console.error('Error 4:', e4)
    else console.log('Total rows in DATABS:', count)
}

test()

// update v1.1
