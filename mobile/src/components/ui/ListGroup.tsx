import { Children, createContext, isValidElement, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { layout, radius, raised, spacing, useThemedStyles, type Palette } from '@/theme';

import { AppText } from './AppText';

const InGroup = createContext(false);

/** True inside a ListGroup: rows drop their own frame and share the group's. */
export function useInListGroup(): boolean {
  return useContext(InGroup);
}

type Props = {
  /** A short heading above the group, e.g. "Recent work". */
  title?: string;
  /** Shown at the right of the heading, e.g. "See all". */
  action?: ReactNode;
  children: ReactNode;
  testID?: string;
};

/**
 * Rows in one rounded panel with hairline dividers (MU-072), like a settings list: lists
 * read as one thing instead of a stack of floating cards.
 */
export function ListGroup({ title, action, children, testID }: Props) {
  const styles = useThemedStyles(makeStyles);
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.wrap} testID={testID}>
      {title || action ? (
        <View style={styles.head}>
          {title ? (
            <AppText variant="label" color="textMuted" role="heading" style={styles.title}>
              {title}
            </AppText>
          ) : null}
          {action}
        </View>
      ) : null}
      {rows.length ? (
        <View style={styles.lifted}>
          <View style={styles.group}>
            <InGroup.Provider value>
              {rows.map((row, index) => (
                <View key={row.key ?? index} style={index > 0 ? styles.divided : undefined}>
                  {row}
                </View>
              ))}
            </InGroup.Provider>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * One row of a grouped list drawn by a FlatList, where the rows cannot be children of a
 * ListGroup: the first and last round the panel's corners, the rest share its sides.
 */
export function ListGroupItem({
  index,
  count,
  children,
}: {
  index: number;
  count: number;
  children: ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View
      style={[
        styles.item,
        index === 0 ? styles.first : styles.divided,
        index === count - 1 && styles.last,
      ]}
    >
      <InGroup.Provider value>{children}</InGroup.Provider>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrap: { gap: spacing.sm },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.xs,
    },
    title: { flex: 1 },
    group: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: layout.borderWidth,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    lifted: { borderRadius: radius.card, backgroundColor: colors.surface, ...raised(colors) },
    divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    item: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderLeftWidth: layout.borderWidth,
      borderRightWidth: layout.borderWidth,
      overflow: 'hidden',
    },
    first: {
      borderTopWidth: layout.borderWidth,
      borderTopLeftRadius: radius.card,
      borderTopRightRadius: radius.card,
    },
    last: {
      borderBottomWidth: layout.borderWidth,
      borderBottomLeftRadius: radius.card,
      borderBottomRightRadius: radius.card,
    },
  });
