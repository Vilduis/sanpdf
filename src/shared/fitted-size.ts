export interface Size { readonly width: number; readonly height: number; }

interface RequestedSize { readonly width: number | undefined; readonly height: number | undefined; }

export function fittedSize(natural: Size, requested: RequestedSize, availableWidth: number, availableHeight: number): Size {
  const ratio = natural.width / natural.height;
  let size: Size;
  if (requested.width !== undefined && requested.height !== undefined) {
    const width = Math.min(requested.width, requested.height * ratio);
    size = { width, height: width / ratio };
  } else if (requested.width !== undefined) {
    size = { width: requested.width, height: requested.width / ratio };
  } else if (requested.height !== undefined) {
    size = { width: requested.height * ratio, height: requested.height };
  } else {
    size = { width: natural.width, height: natural.height };
  }
  const scale = Math.min(1, availableWidth / size.width, availableHeight / size.height);
  return { width: size.width * scale, height: size.height * scale };
}
