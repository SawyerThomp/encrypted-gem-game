import AppraiseClient from "./AppraiseClient";

export async function generateStaticParams() {
  // For static export, return a placeholder param
  // Actual routing will be handled client-side
  return [{ gemId: "0" }];
}

export default function AppraisePage() {
  return <AppraiseClient />;
}
