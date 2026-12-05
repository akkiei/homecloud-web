"use client";

import Lightbox from "yet-another-react-lightbox";
import Captions from "yet-another-react-lightbox/plugins/captions";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Download from "yet-another-react-lightbox/plugins/download";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/captions.css";
import "yet-another-react-lightbox/plugins/counter.css";

import type { Entry } from "@/lib/client/types";

/**
 * Full-screen photos: swipe between them, pinch or wheel to zoom, swipe down
 * to close. The 256 px thumbnail shows at once while the 2048 px preview
 * loads; Download fetches the original file.
 */
export function PhotoViewer({
  photos,
  index,
  url,
  onClose,
  onIndex,
}: {
  photos: Entry[];
  index: number;
  url: (relative: string) => string;
  onClose: () => void;
  onIndex: (i: number) => void;
}) {
  const slides = photos.map((p) => ({
    src: url(p.previewUrl ?? p.downloadUrl ?? ""),
    alt: p.name,
    description: p.name,
    download: p.downloadUrl ? { url: url(p.downloadUrl), filename: p.name } : undefined,
    srcSet: p.thumbUrl ? [{ src: url(p.thumbUrl), width: 256, height: 256 }] : undefined,
  }));
  return (
    <Lightbox
      open
      close={onClose}
      index={index}
      slides={slides}
      plugins={[Zoom, Captions, Counter, Download]}
      on={{ view: ({ index: i }) => onIndex(i) }}
      controller={{ closeOnPullDown: true, closeOnBackdropClick: true }}
      carousel={{ finite: photos.length <= 1, preload: 2 }}
      zoom={{ maxZoomPixelRatio: 3, scrollToZoom: true }}
      captions={{ showToggle: false, descriptionTextAlign: "center" }}
      styles={{ container: { backgroundColor: "rgba(0,0,0,0.95)" } }}
    />
  );
}
