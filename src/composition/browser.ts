interface BlobLike {
  readonly size: number;
  readonly type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

export type PlatformBlob = typeof globalThis extends { Blob: { prototype: infer B } } ? B : BlobLike;

interface DownloadLink {
  href: string;
  download: string;
  click(): void;
  remove(): void;
}

interface BrowserDocument {
  readonly body: { append(link: DownloadLink): void };
  createElement(tag: "a"): DownloadLink;
}

interface Platform {
  readonly Blob: new (parts: readonly Uint8Array[], options: { readonly type: string }) => PlatformBlob;
  readonly URL: { createObjectURL(blob: PlatformBlob): string; revokeObjectURL(url: string): void };
  readonly document?: BrowserDocument;
  setTimeout(callback: () => void, milliseconds: number): unknown;
}

const REVOKE_DELAY_MS = 60_000;

const platform = globalThis as unknown as Platform;

export function createPDFBlob(bytes: Uint8Array): PlatformBlob {
  return new platform.Blob([bytes], { type: "application/pdf" });
}

export function requireDocument(): BrowserDocument {
  const { document } = platform;
  if (document === undefined) throw new Error("download() solo está disponible en el navegador. En Node.js usa save().");
  return document;
}

export function downloadBlob(document: BrowserDocument, blob: PlatformBlob, name: string): void {
  const url = platform.URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
  } finally {
    platform.setTimeout(() => platform.URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  }
}
