import { DashboardContent } from '../features/manage-urls/components/dashboard-content';
import { AppLayout } from '../layouts/app-layout';

export function DashboardPage() {
  return (
    <AppLayout wide>
      <DashboardContent />
    </AppLayout>
  );
}
