import { ComingSoon } from "@/app/_components/coming-soon";

export default async function BoardPage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  return <ComingSoon title="Vista del tablero" description={`La interfaz operativa de “${boardId}” será la próxima etapa.`} />;
}
