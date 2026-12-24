import type { Metadata } from 'next';
import ConsultForm from '@/features/consult/ConsultForm';

export const metadata: Metadata = { title: 'Consult' };

export default function ConsultPage() {
  return (
    <div className="container container--narrow page-body">
      <h1 className="heading-tarot page-title page-title--site">Consult</h1>
      <ConsultForm />
    </div>
  );
}
