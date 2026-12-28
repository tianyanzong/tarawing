'use client';
import { useDevices } from './useDevices';

const day = (iso: string) => new Date(iso).toLocaleDateString();

/** Every sign-in of the customer, each with a way to end it; this browser signs out in the menu. */
export default function DeviceList() {
  const { devices, busyId, error, end } = useDevices();
  return (
    <>
      {error && <p className="form-error" role="alert">{error}</p>}
      {devices.length > 0 && (
        <div className="table-scroll mb-20">
          <table className="data-table data-table--cards">
            <thead><tr><th>Device</th><th>Signed in</th><th>Last used</th><th></th></tr></thead>
            <tbody>
              {devices.map(({ id, device, createdAt, lastSeenAt, current }) => (
                <tr key={id}>
                  <td data-label="Device"><strong>{device}</strong></td>
                  <td data-label="Signed in">{day(createdAt)}</td>
                  <td data-label="Last used">{day(lastSeenAt)}</td>
                  <td>
                    {current ? <span className="tag tag--sky">This browser</span> : (
                      <button type="button" className="btn btn-ghost btn-compact" aria-label={`Sign out ${device}`}
                        onClick={() => end(id)} disabled={busyId === id}>Sign out</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="form-note mb-14">
        A device that signed in before this list was added is missing here until it signs in again. If you do not know one, or miss one, sign out on every device and change your password.
      </p>
    </>
  );
}
