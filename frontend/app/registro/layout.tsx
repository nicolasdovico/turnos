import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Crear Cuenta | TurnosFlow",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RegistroLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
