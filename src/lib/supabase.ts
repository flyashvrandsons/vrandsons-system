import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://fvwhtzxqsnkvlskewwfo.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ2d2h0enhxc25rdmxza2V3d2ZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NjI5MTksImV4cCI6MjExMTQzODkxOX0.LRrbsTQ0XRBBciibPmNF1DcgDEeR9_FiwchLumC7wXs';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_URL !== 'https://your-project.supabase.co'
    ? import.meta.env.VITE_SUPABASE_URL
    : '') || DEFAULT_SUPABASE_URL;

const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl !== 'https://your-project.supabase.co'
);

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
