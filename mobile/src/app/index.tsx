import { Redirect } from 'expo-router';

import { ROLE_HOME, useSession } from '@/session';

/** Entry route: sends each user to their own area. Never renders content itself. */
export default function Index() {
  const session = useSession();
  if (session.status === 'loading') {
    return null;
  }
  if (session.status === 'signedIn') {
    if (session.mustChangePassword) {
      return <Redirect href="/change-password" />;
    }
    return <Redirect href={ROLE_HOME[session.role]} />;
  }
  return <Redirect href="/login" />;
}
