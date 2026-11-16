/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PRO_CHECKOUT_URL?: string;
  readonly VITE_PRO_PRICE?: string;
  readonly VITE_CONTACT_EMAIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
