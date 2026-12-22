import { useParams } from 'react-router-dom';
import { LinkDetails } from '../features/link-analytics/components/link-details';
import { AppLayout } from '../layouts/app-layout';

export function LinkDetailsPage() {
  const { id = '' } = useParams();

  return (
    <AppLayout wide>
      <LinkDetails urlId={id} />
    </AppLayout>
  );
}
