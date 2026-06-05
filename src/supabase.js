import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://vyfelfwnclzswmgntzwi.supabase.co';
// Paste your publishable anon key here (Settings → API → "Publishable" key).
// Safe to expose — RLS protects all data.
const SUPABASE_ANON_KEY = 'PASTE_YOUR_ANON_KEY_HERE';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
