import Entry from "@/components/entry";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <Entry slug={(await params).slug} />;
}
