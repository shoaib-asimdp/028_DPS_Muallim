import { render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusChip,
  TextField,
} from '@/components/ui';
import { colors, textVariants } from '@/theme';

describe('AppText', () => {
  it('applies the variant typography and colour token', async () => {
    await render(
      <AppText variant="caption" color="danger">
        Small print
      </AppText>,
    );
    expect(screen.getByText('Small print')).toHaveStyle({
      fontSize: textVariants.caption.fontSize,
      color: colors.danger,
    });
  });

  it('marks headings for screen readers', async () => {
    await render(<AppText variant="title">Students</AppText>);
    expect(screen.getByRole('header', { name: 'Students' })).toBeOnTheScreen();
  });
});

describe('Button', () => {
  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)(
    'renders the %s variant and handles a press',
    async (variant) => {
      const onPress = jest.fn();
      await render(<Button title="Save" variant={variant} onPress={onPress} />);

      await userEvent.setup().press(screen.getByRole('button', { name: 'Save' }));

      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );

  it('shows a spinner, reports busy and ignores presses while loading', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" loading onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Save' });

    await userEvent.setup().press(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    expect(screen.getByTestId('button-spinner')).toBeOnTheScreen();
  });

  it('ignores presses when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" disabled onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Save' });

    await userEvent.setup().press(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(screen.queryByTestId('button-spinner')).not.toBeOnTheScreen();
  });
});

describe('TextField', () => {
  it('is labelled, shows helper text and reports typed text', async () => {
    const onChangeText = jest.fn();
    await render(
      <TextField label="Full name" helperText="As used at the masjid" onChangeText={onChangeText} />,
    );

    await userEvent.setup().type(screen.getByLabelText('Full name'), 'Aisha');

    expect(onChangeText).toHaveBeenLastCalledWith('Aisha');
    expect(screen.getByText('As used at the masjid')).toBeOnTheScreen();
  });

  it('shows the error instead of the helper text', async () => {
    await render(<TextField label="Full name" helperText="Helper" error="Field required" />);

    expect(screen.getByText('Field required')).toHaveStyle({ color: colors.danger });
    expect(screen.queryByText('Helper')).not.toBeOnTheScreen();
  });

  it('can be read-only', async () => {
    await render(<TextField label="Login ID" value="aisha01" editable={false} />);
    expect(screen.getByLabelText('Login ID')).toBeDisabled();
    expect(screen.getByDisplayValue('aisha01')).toBeOnTheScreen();
  });
});

describe('StatusChip', () => {
  it.each(['success', 'warning', 'danger', 'info', 'neutral'] as const)(
    'renders the %s tone with its label as text',
    async (tone) => {
      await render(<StatusChip label={`Status ${tone}`} tone={tone} />);
      expect(screen.getByText(`Status ${tone}`)).toBeOnTheScreen();
      expect(screen.getByTestId(`status-chip-${tone}`)).toHaveAccessibleName(`Status ${tone}`);
    },
  );
});

describe('state components', () => {
  it('EmptyState shows its message and runs its action', async () => {
    const onAction = jest.fn();
    await render(
      <EmptyState title="No students yet" message="Add your first student." actionLabel="Add student" onAction={onAction} />,
    );

    await userEvent.setup().press(screen.getByRole('button', { name: 'Add student' }));

    expect(screen.getByText('No students yet')).toBeOnTheScreen();
    expect(screen.getByText('Add your first student.')).toBeOnTheScreen();
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('EmptyState has no button without an action', async () => {
    await render(<EmptyState title="Nothing here" />);
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('ErrorState shows a safe default message and retries', async () => {
    const onRetry = jest.fn();
    await render(<ErrorState onRetry={onRetry} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('Something went wrong')).toBeOnTheScreen();
    expect(screen.getByText('An unexpected error occurred. Please try again.')).toBeOnTheScreen();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('LoadingState is announced as busy', async () => {
    await render(<LoadingState label="Loading students" />);
    expect(screen.getByTestId('loading-state')).toBeBusy();
    expect(screen.getByText('Loading students')).toBeOnTheScreen();
  });
});

describe('layout components', () => {
  it('Screen renders its children, scrollable or not', async () => {
    await render(
      <Screen testID="scrolling">
        <Text>Inside a scroll view</Text>
      </Screen>,
    );
    expect(screen.getByText('Inside a scroll view')).toBeOnTheScreen();

    await render(
      <Screen scroll={false} centered>
        <Text>Fixed content</Text>
      </Screen>,
    );
    expect(screen.getByText('Fixed content')).toBeOnTheScreen();
  });

  it('Card renders its children on a surface', async () => {
    await render(
      <Card testID="card">
        <Text>Card body</Text>
      </Card>,
    );
    expect(screen.getByTestId('card')).toHaveStyle({ backgroundColor: colors.surface });
    expect(screen.getByText('Card body')).toBeOnTheScreen();
  });
});
