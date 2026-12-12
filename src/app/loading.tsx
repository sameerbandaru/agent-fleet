import { FleetMark } from "@/components/fleet-mark";

export default function Loading() {
  return (
    <div className="fleet-loading">
      <FleetMark size={52} />
      <div className="fleet-loading-bar" />
      <p>Loading your fleet…</p>
    </div>
  );
}
