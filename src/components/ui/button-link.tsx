const styles = {
  primary: "bg-brand text-page hover:brightness-110",
  outline: "border border-muted/40 text-body hover:border-brand",
};

export function ButtonLink({
  href,
  variant = "primary",
  children,
}: {
  href: string;
  variant?: keyof typeof styles;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className={`inline-block rounded-full px-6 py-3 font-semibold transition ${styles[variant]}`}
    >
      {children}
    </a>
  );
}
