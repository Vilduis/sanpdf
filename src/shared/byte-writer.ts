import { asciiBytes } from "./encoding.js";

export type OutputBytes = ReturnType<typeof Uint8Array.from>;

export class ByteWriter {
  private readonly chunks: Uint8Array[] = [];
  private byteLength = 0;

  get length(): number {
    return this.byteLength;
  }

  write(bytes: Uint8Array): void {
    const copy = bytes.slice();
    this.chunks.push(copy);
    this.byteLength += copy.length;
  }

  writeAscii(text: string): void {
    this.write(asciiBytes(text));
  }

  toBytes(): OutputBytes {
    const result = new Uint8Array(this.length);
    let offset = 0;
    for (const chunk of this.chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }
}
