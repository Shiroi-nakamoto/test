const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function test() {
  const { data, error } = await supabase
    .from('DATABS')
    .select('match_hash, team1_player1_brawler_id, team1_player2_brawler_id, team1_player3_brawler_id, team2_player1_brawler_id, team2_player2_brawler_id, team2_player3_brawler_id')
    .or('team1_player1_brawler_id.ilike.%unknown%,team1_player2_brawler_id.ilike.%unknown%,team1_player3_brawler_id.ilike.%unknown%,team2_player1_brawler_id.ilike.%unknown%,team2_player2_brawler_id.ilike.%unknown%,team2_player3_brawler_id.ilike.%unknown%')
    .limit(5);

  console.log("Matches with unknown id:", data?.length);
  console.log(data);
}

test();

// update v1.1
