import { Suspense } from "react";

import { FileBrowser } from "@/components/files/file-browser";

export const metadata = { title: "Files · HomeCloud" };

export default function FilesPage() {
  return (
    <Suspense>
      <FileBrowser />
    </Suspense>
  );
}
