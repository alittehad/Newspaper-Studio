declare module "pagedjs" {
  export class Previewer {
    preview(content: Document | HTMLElement | string, stylesheets?: string[], renderTo?: HTMLElement): Promise<unknown>;
  }
}