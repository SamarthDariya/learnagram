import { StudioEditor } from "@/components/studio/StudioEditor";

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  return <StudioEditor id={(await params).id} />;
}
