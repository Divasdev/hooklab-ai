/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PRO_CHECKOUT_URL?: string;
  readonly VITE_PRO_PRICE?: string;
  readonly VITE_CONTACT_EMAIL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
