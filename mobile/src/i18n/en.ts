/** English UI strings (v1 is English-only; ARCHITECTURE §6.3). Keys are grouped by area. */
export const en = {
  'app.name': 'Muallim',
  'common.retry': 'Try again',
  'common.loading': 'Loading…',
  'common.goHome': 'Go to the start screen',
  'error.title': 'Something went wrong',
  'error.unexpected': 'An unexpected error occurred. Please try again.',
  'error.network': "Can't reach the server. Check your connection and try again.",
  'error.timeout': 'The server took too long to respond. Please try again.',
  'error.invalidResponse': 'The server sent a response the app could not read.',
  'notFound.title': 'Page not found',
  'notFound.message': "This screen doesn't exist or isn't available to you.",
  'auth.title': 'Sign in',
  'auth.subtitle': 'Sign in with the login ID and password from your Muallim.',
  'auth.loginId': 'Login ID',
  'auth.password': 'Password',
  'auth.submit': 'Sign in',
  'auth.signOut': 'Sign out',
  'auth.signOutEverywhere': 'Sign out on all devices',
  'auth.storageFailed': "Signed in, but this device couldn't store your session securely. Please try again.",
  'role.muallim': 'Muallim',
  'role.parent': 'Parent',
  'role.student': 'Student',
  'home.muallim.title': 'Muallim home',
  'home.muallim.placeholder':
    "Your students, today's lessons and reports will appear here.",
  'home.parent.title': 'Parent home',
  'home.parent.placeholder':
    "Your child's progress, homework and attendance will appear here.",
  'home.student.title': 'Student home',
  'home.student.placeholder': 'Your lessons, homework and revision will appear here.',
  'home.comingSoon': 'Coming soon',
} as const;

export type StringKey = keyof typeof en;
