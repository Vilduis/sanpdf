import type { FormGraphicsState, PDFForm } from "../../core/pdf-form.js";
import type { PDFValue } from "../../core/objects.js";
import type { StandardFont } from "../text/fonts/standard-fonts.js";

export class Canvas {
  private readonly commands: string[] = [];
  private readonly fonts = new Map<StandardFont, string>();
  private readonly graphicsStates = new Map<string, FormGraphicsState>();
  private readonly stateNames = new Map<number, string>();
  private readonly patterns = new Map<string, PDFValue>();
  private readonly forms = new Map<PDFForm, string>();

  constructor(readonly width: number, readonly height: number) {}

  child(): Canvas {
    return new Canvas(this.width, this.height);
  }

  add(...commands: string[]): void {
    for (const command of commands) this.commands.push(command);
  }

  font(font: StandardFont): string {
    const name = this.fonts.get(font) ?? `F${this.fonts.size + 1}`;
    this.fonts.set(font, name);
    return name;
  }

  state(alpha: number, mask?: PDFForm): string {
    let name = mask ? undefined : this.stateNames.get(alpha);
    if (name === undefined) {
      name = `G${this.graphicsStates.size + 1}`;
      this.graphicsStates.set(name, { alpha, mask });
      if (!mask) this.stateNames.set(alpha, name);
    }
    return name;
  }

  pattern(value: PDFValue): string {
    const name = `P${this.patterns.size + 1}`;
    this.patterns.set(name, value);
    return name;
  }

  draw(form: PDFForm): string {
    const name = this.forms.get(form) ?? `X${this.forms.size + 1}`;
    this.forms.set(form, name);
    return name;
  }

  toForm(group?: "DeviceRGB" | "DeviceGray"): PDFForm {
    return {
      width: this.width, height: this.height, group, content: this.commands.join("\n"),
      fonts: this.fonts, graphicsStates: this.graphicsStates, patterns: this.patterns, forms: this.forms,
    };
  }
}
