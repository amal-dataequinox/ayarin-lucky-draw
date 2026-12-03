import Workspace from "@/components/workspace";
/** Keep workspace chrome and loaded data mounted across all dashboard routes. */
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Workspace />
      {children}
    </>
  );
}
