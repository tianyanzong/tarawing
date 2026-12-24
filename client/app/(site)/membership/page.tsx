import type { Metadata } from 'next';
import MembershipView from '@/features/membership/MembershipView';

export const metadata: Metadata = {
  title: 'Membership',
  description: 'Advanced and VIP membership: lower prices on Deep Insights and consultations, and a free trial.',
};

export default function MembershipPage() {
  return (
    <div className="container page-body">
      <h1 className="heading-tarot page-title page-title--site mb-8">Membership</h1>
      <p className="form-note mb-28">
        Advanced and VIP members pay less for reports and consultations.
      </p>
      <MembershipView />
    </div>
  );
}
