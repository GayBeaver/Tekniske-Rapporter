export function SetupPage() {
  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="auth-logo">
          <img src="/icon.svg" alt="" />
          Tekniske Rapporter
        </div>
        <h1>Opsætning mangler</h1>
        <p>Appen kender ikke din Supabase-database endnu.</p>
        <ol>
          <li>
            Kopiér filen <code>.env.example</code> til <code>.env.local</code>.
          </li>
          <li>
            Udfyld <code>VITE_SUPABASE_URL</code> og <code>VITE_SUPABASE_ANON_KEY</code> fra Supabase under Project
            Settings, API.
          </li>
          <li>
            Genstart med <code>npm run dev</code>.
          </li>
        </ol>
        <p className="muted">Se README.md for hele vejledningen.</p>
      </div>
    </div>
  )
}
