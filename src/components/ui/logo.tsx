import Image from "next/image";

export function Logo({ name, className }: { name: string; className?: string }) {
  return (
    <Image
      src="/images/brand/logo.png"
      alt={name}
      width={900}
      height={224}
      priority
      className={`h-auto ${className ?? ""}`}
    />
  );
}
