import type { Metadata } from 'next';
import MembershipView from '@/features/membership/MembershipView';

export const metadata: Metadata = {
  title: 'Membership',
  description: 'Advanced and VIP membership: lower prices on Deep Insights and consultations, and a free trial.',
};

export default function MembershipPage() {
  return (
    <div className="container" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 34, marginBottom: 8 }}>Membership</h1>
      <p className="form-note" style={{ marginBottom: 28 }}>
        The free reports stay free for everyone. Members pay less for Deep Insights reports and consultations.
      </p>
      <MembershipView />
    </div>
  );
}
