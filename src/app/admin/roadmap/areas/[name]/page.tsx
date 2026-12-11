import { RoadmapAreaPage } from "@/components/admin/roadmap/RoadmapAreas";

export default async function AdminRoadmapAreaPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <RoadmapAreaPage name={decodeURIComponent(name)} />;
}
