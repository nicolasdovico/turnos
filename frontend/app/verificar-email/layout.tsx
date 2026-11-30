import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verificar Email | TurnosFlow",
  robots: {
    index: false,
    follow: false,
  },
};

export default function VerificarEmailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
