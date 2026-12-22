import { AuthCallback } from './AuthCallback';
import { ForgotPassword } from './ForgotPassword';
import { Login } from './Login';
import { ResetPassword } from './ResetPassword';
import { Signup } from './Signup';

const pages = {
  login: Login,
  signup: Signup,
  forgot: ForgotPassword,
  reset: ResetPassword,
  callback: AuthCallback,
};
export type AuthPageKind = keyof typeof pages;

/** All sign-in pages in one download, since people move between them. */
export default function AuthPage({ kind }: { kind: AuthPageKind }) {
  const Page = pages[kind];
  return <Page />;
}
