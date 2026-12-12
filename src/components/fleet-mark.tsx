import Image from "next/image";

// Next.js serves the browser icon from src/app/icon.svg.
export const FLEET_ICON = "/icon.svg";

export function FleetMark({ size }: { size: number }) {
  return (
    <Image
      src={FLEET_ICON}
      alt=""
      width={size}
      height={Math.round(size * 0.8)}
      unoptimized
    />
  );
}
