import { Link } from 'react-router-dom';

import { supabaseConfig } from '../../config/supabase';
import { primaryButton } from '../styles';

/** Accounts need a Supabase project. Without one, say so and offer the app. */
export function AccountsUnavailable() {
  return (
    <div className="mt-3">
      <p className="text-sm leading-6 text-secondary">
        Accounts aren't open here yet. Everything else works without one, and
        your work is kept in this browser.
      </p>
      {import.meta.env.DEV ? (
        <div
          role="note"
          className="mt-5 rounded-lg border border-amber/40 bg-amber/10 px-4 py-3 text-sm leading-6"
        >
          <p className="font-semibold text-primary">Setup needed</p>
          <p className="mt-1 text-primary">{supabaseConfig.problem}</p>
          <p className="mt-1 text-secondary">
            Add both to .env.local and restart the dev server. The steps are in
            docs/SUPABASE_SETUP.md. Only you see this box, while developing.
          </p>
        </div>
      ) : null}
      <Link to="/app" className={`${primaryButton} mt-6`}>
        Open the app
      </Link>
    </div>
  );
}
