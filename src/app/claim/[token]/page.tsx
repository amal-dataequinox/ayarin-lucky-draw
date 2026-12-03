import Claim from "@/components/claim";
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <Claim token={(await params).token} />;
}
