import { Logo } from "@/components/ui/logo";

/** The logo in a white circle with a red and blue ring travelling around it. */
export function LogoRing({ name }: { name: string }) {
  return (
    <div className="relative mx-auto grid size-56 place-items-center">
      <div
        aria-hidden
        className="absolute inset-0 animate-spin rounded-full border-[6px] border-body/10 border-t-brand border-b-royal [animation-duration:1.6s]"
      />
      <Logo name={name} className="w-44" />
    </div>
  );
}
