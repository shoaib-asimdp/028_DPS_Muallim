import { SelectedChildProvider } from '@/features/children/SelectedChild';
import { RoleStack } from '@/navigation/RoleStack';

export default function ParentLayout() {
  return (
    <SelectedChildProvider>
      <RoleStack />
    </SelectedChildProvider>
  );
}
