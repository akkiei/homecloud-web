import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function make(d: string | string[], displayName: string) {
  const paths = Array.isArray(d) ? d : [d];
  const Icon = ({ size = 22, ...props }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {paths.map((p) => (
        <path key={p} d={p} />
      ))}
    </svg>
  );
  Icon.displayName = displayName;
  return Icon;
}

export const FolderIcon = make("M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "FolderIcon");
export const ShareIcon = make(["M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M8 13h8"], "ShareIcon");
export const FileIcon = make(["M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z", "M14 3v5h5"], "FileIcon");
export const ImageIcon = make(["M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "m21 15-5-5L5 20", "M8.5 9.5h.01"], "ImageIcon");
export const VideoIcon = make(["M4 6h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", "m17 10 5-3v10l-5-3"], "VideoIcon");
export const MusicIcon = make(["M9 18V5l12-2v13", "M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3z", "M21 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z"], "MusicIcon");
export const PdfIcon = make(["M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z", "M14 3v5h5", "M8 15h8M8 18h5"], "PdfIcon");
export const BackIcon = make("m15 18-6-6 6-6", "BackIcon");
export const ChevronIcon = make("m9 18 6-6-6-6", "ChevronIcon");
export const PlusIcon = make("M12 5v14M5 12h14", "PlusIcon");
export const CheckIcon = make("m5 12 5 5L20 7", "CheckIcon");
export const CloseIcon = make("M18 6 6 18M6 6l12 12", "CloseIcon");
export const GridIcon = make(["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"], "GridIcon");
export const ListIcon = make(["M8 6h13", "M8 12h13", "M8 18h13", "M3 6h.01", "M3 12h.01", "M3 18h.01"], "ListIcon");
export const TrashIcon = make(["M3 6h18", "M8 6V4h8v2", "M19 6l-1 14H6L5 6"], "TrashIcon");
export const DownloadIcon = make(["M12 3v12", "m7 10 5 5 5-5", "M5 21h14"], "DownloadIcon");
export const MoveIcon = make(["M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "m12 10 3 3-3 3", "M9 13h6"], "MoveIcon");
export const RenameIcon = make(["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"], "RenameIcon");
export const RefreshIcon = make(["M21 12a9 9 0 1 1-3-6.7L21 8", "M21 3v5h-5"], "RefreshIcon");
export const SearchIcon = make(["M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z", "m21 21-4.3-4.3"], "SearchIcon");
export const MenuIcon = make(["M12 5h.01", "M12 12h.01", "M12 19h.01"], "MenuIcon");
export const LockIcon = make(["M5 11h14v10H5z", "M8 11V7a4 4 0 0 1 8 0v4"], "LockIcon");
export const SettingsIcon = make(["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"], "SettingsIcon");
export const UploadIcon = make(["M12 21V9", "m7 14 5-5 5 5", "M5 3h14"], "UploadIcon");
export const CameraIcon = make(["M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z", "M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"], "CameraIcon");
export const RestoreIcon = make(["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"], "RestoreIcon");

/** Icon for a file, chosen by MIME type. */
export function MimeIcon({ mime, ...props }: IconProps & { mime: string | undefined }) {
  if (mime?.startsWith("image/")) return <ImageIcon {...props} />;
  if (mime?.startsWith("video/")) return <VideoIcon {...props} />;
  if (mime?.startsWith("audio/")) return <MusicIcon {...props} />;
  if (mime === "application/pdf") return <PdfIcon {...props} />;
  return <FileIcon {...props} />;
}
