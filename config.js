// Online features stay hidden until both values are filled in.
// Both are safe to publish: they are the project's public address and public key. Never put a secret or service_role key here.
window.BLOCKWAKE = {
  url: '',               // https://YOUR-PROJECT.supabase.co
  key: '',               // the publishable (or anon) key
  providers: ['discord'],// sign-in buttons. Each one must also be switched on in Supabase
  email: false           // sign-in links by email. Needs your own mail sender set up in Supabase first
};
