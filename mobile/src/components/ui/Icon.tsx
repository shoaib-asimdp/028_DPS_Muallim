import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { I18nManager, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';

import { useColors, type ColorToken } from '@/theme';

/**
 * The app's icons by meaning (MU-071): SF Symbols on iOS, Material Symbols on Android and
 * the web (expo-symbols, a font on Android: nothing extra is needed in Expo Go).
 */
export const ICONS = {
  home: { ios: 'house', android: 'home' },
  students: { ios: 'person.2', android: 'groups' },
  today: { ios: 'calendar', android: 'calendar_today' },
  reports: { ios: 'chart.bar', android: 'bar_chart' },
  more: { ios: 'ellipsis.circle', android: 'more_horiz' },
  progress: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up' },
  lessons: { ios: 'book', android: 'menu_book' },
  homework: { ios: 'checklist', android: 'assignment' },
  attendance: { ios: 'calendar.badge.checkmark', android: 'event_available' },
  alerts: { ios: 'bell', android: 'notifications' },
  mistakes: { ios: 'exclamationmark.triangle', android: 'report_problem' },
  revision: { ios: 'arrow.triangle.2.circlepath', android: 'autorenew' },
  parents: { ios: 'person.3', android: 'family_restroom' },
  subjects: { ios: 'square.grid.2x2', android: 'category' },
  books: { ios: 'books.vertical', android: 'auto_stories' },
  quran: { ios: 'book.closed', android: 'menu_book' },
  profile: { ios: 'person.crop.circle', android: 'account_circle' },
  add: { ios: 'plus', android: 'add' },
  addPerson: { ios: 'person.badge.plus', android: 'person_add' },
  edit: { ios: 'pencil', android: 'edit' },
  save: { ios: 'checkmark', android: 'check' },
  done: { ios: 'checkmark.circle', android: 'check_circle' },
  archive: { ios: 'archivebox', android: 'archive' },
  restore: { ios: 'arrow.uturn.backward', android: 'unarchive' },
  video: { ios: 'video', android: 'videocam' },
  send: { ios: 'paperplane', android: 'send' },
  link: { ios: 'link', android: 'link' },
  pdf: { ios: 'doc.badge.plus', android: 'upload_file' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  signOut: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  password: { ios: 'key', android: 'key' },
  star: { ios: 'star', android: 'star' },
  clock: { ios: 'clock', android: 'schedule' },
  history: { ios: 'clock.arrow.circlepath', android: 'history' },
  inbox: { ios: 'tray', android: 'inbox' },
  offline: { ios: 'wifi.slash', android: 'wifi_off' },
  error: { ios: 'exclamationmark.circle', android: 'error' },
  settings: { ios: 'gearshape', android: 'settings' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  open: { ios: 'arrow.up.right.square', android: 'open_in_new' },
  search: { ios: 'magnifyingglass', android: 'search' },
} as const satisfies Record<string, { ios: SymbolViewProps['name'] & string; android: string }>;

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  size?: number;
  /** A theme colour; `tint` (a raw colour, e.g. from the tab bar) wins when given. */
  color?: ColorToken;
  tint?: ColorValue;
  /** Arrows and chevrons point the other way in right-to-left (Urdu) layout. */
  directional?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A decorative icon: screen readers skip it, the text beside it says the same. */
export function Icon({ name, size = 22, color = 'textMuted', tint, directional, style }: Props) {
  const colors = useColors();
  const symbol = ICONS[name];
  return (
    <SymbolView
      testID={`icon-${name}`}
      name={{ ios: symbol.ios, android: symbol.android, web: symbol.android } as never}
      size={size}
      tintColor={tint ?? colors[color]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[directional && I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : null, style]}
    />
  );
}
