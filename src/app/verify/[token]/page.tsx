import Verify from "@/components/verify";
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <Verify token={(await params).token} />;
}
