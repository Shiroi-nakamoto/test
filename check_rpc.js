const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  const { data, error } = await supabase.rpc('get_brawler_analytics', {
    p_brawler_id: 16000012,
    p_map_name: 'all',
    p_mode: 'all',
    p_region: 'ALL',
    p_days: 30,
    p_decisive_only: false
  });

  console.log("RPC Error:", error);
  console.log("RPC Data totalMatchesAnalyzed:", data?.totalMatchesAnalyzed);
  
  // also test 0 days
  const { data: data2 } = await supabase.rpc('get_brawler_analytics', {
    p_brawler_id: 16000012,
    p_map_name: 'all',
    p_mode: 'all',
    p_region: 'ALL',
    p_days: 0,
    p_decisive_only: false
  });
  console.log("RPC Data totalMatchesAnalyzed (0 days):", data2?.totalMatchesAnalyzed);
}

test();

// update v1.1
