export async function generateStaticParams() {
  // For static export, return a placeholder param
  // Actual routing will be handled client-side
  return [{ gemId: "0" }];
}

export default function GemLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

