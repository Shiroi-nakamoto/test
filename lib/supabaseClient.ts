import { createClient, SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
const supabaseServiceKey = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_TOKEN || ''

const supabaseOldUrl = process.env.NEXT_PUBLIC_OLD_SUPABASE_URL || ''
const supabaseOldAnonKey = process.env.NEXT_PUBLIC_OLD_SUPABASE_ANON_KEY || ''

// For self-hosted instances, we prefer the JWT Service Role token if the anon key is in sb_ cloud format
const primaryKey = supabaseServiceKey || supabaseAnonKey

if (!supabaseUrl || !primaryKey) {
  console.warn('[supabaseClient] Missing primary Supabase environment variables — client will not work until they are set.')
}

// Client for the new database (e.g., standard matches, players, map database)
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  primaryKey || 'placeholder-key',
  {
    auth: {
      persistSession: false,
    },
  }
)

// Client for the old/third database (e.g., access_registry, db2/bans, user_prep_notes)
export const supabaseOld: SupabaseClient = supabaseOldUrl && supabaseOldAnonKey
  ? createClient(supabaseOldUrl, supabaseOldAnonKey, {
      auth: {
        persistSession: false,
      },
    })
  : supabase // Fallback to primary if old is not defined

// update v1.1
