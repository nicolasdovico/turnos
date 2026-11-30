import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Recuperar Contraseña | TurnosFlow",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RecuperarPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
