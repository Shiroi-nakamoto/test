
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env.local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function inspectDb2() {
  const { data, error } = await supabase
    .from('db2')
    .select('match_id, set_number, team_a_name, team_b_name, match_date')
    .limit(20)
    .order('match_date', { ascending: false });

  if (error) {
    console.error('Error fetching data:', error);
    return;
  }

  console.log('DB2 Sample Data (20 rows):');
  data.forEach(row => {
    console.log(`ID: ${row.match_id}, Set: ${row.set_number}, Teams: ${row.team_a_name} vs ${row.team_b_name}, Date: ${row.match_date}`);
  });
}

inspectDb2();

// update v1.1
