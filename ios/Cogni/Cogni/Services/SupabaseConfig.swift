import Foundation

// The same project the site uses (src/app/supabaseConfig.js). The anon key is
// safe to ship: it only reaches what Row Level Security and the function
// grants allow. Never put the service_role key in the app.
enum SupabaseConfig {
    static let url = URL(string: "https://vuydvhvlcagelwbztewx.supabase.co")!
    static let anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ1eWR2aHZsY2FnZWx3Ynp0ZXd4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ4MzkzMzUsImV4cCI6MjEwMDQxNTMzNX0.Lzs4Yj5kMKEbzXsEuOKsbaZPTeQyCIND3dpoPN4vK2c"
}
