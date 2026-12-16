import type { Metadata } from 'next';
import ConsultForm from '@/features/consult/ConsultForm';

export const metadata: Metadata = { title: 'Consult' };

export default function ConsultPage() {
  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 20 }}>Consult</h1>
      <ConsultForm />
    </div>
  );
}
