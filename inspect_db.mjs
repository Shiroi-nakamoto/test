
import { supabase } from './lib/supabaseClient.js';

async function inspectTable() {
    const { data, error } = await supabase
        .from('db1')
        .select('*')
        .limit(1);

    if (error) {
        console.error('Error fetching from db1:', error);
        return;
    }

    if (data && data.length > 0) {
        console.log('Columns in db1:');
        console.log(Object.keys(data[0]));
    } else {
        console.log('No data found in db1');
    }
}

inspectTable();

// update v1.1
