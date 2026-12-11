declare module "foliate-js/view.js" {
  export class View extends HTMLElement {
    book: FoliateBook | null;
    renderer: FoliateRenderer | null;
    isFixedLayout: boolean;
    lastLocation: FoliateRelocateDetail | null;
    open(book: File | string): Promise<void>;
    close(): void;
    init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>;
    goTo(target: string | number): Promise<unknown>;
    goToFraction(fraction: number): Promise<unknown>;
    prev(distance?: number): Promise<void>;
    next(distance?: number): Promise<void>;
  }
}

export interface FoliateTocItem {
  label: string;
  href: string;
  subitems?: FoliateTocItem[] | null;
}

export interface FoliateBook {
  toc?: FoliateTocItem[] | null;
  metadata?: {
    title?: string | Record<string, string>;
    author?: unknown;
    language?: string | string[];
  };
  sections?: unknown[];
}

export interface FoliateRenderer extends HTMLElement {
  setStyles?(styles: string | [string, string]): void;
  goTo?(target: unknown): Promise<void>;
  next?(distance?: number): Promise<void>;
  prev?(distance?: number): Promise<void>;
}

export interface FoliateRelocateDetail {
  fraction?: number;
  cfi?: string;
  tocItem?: FoliateTocItem | null;
  pageItem?: { label?: string } | null;
  location?: {
    current?: number;
    next?: number;
    total?: number;
  };
  section?: {
    current?: number;
    total?: number;
  };
}

export interface FoliateViewElement extends HTMLElement {
  book: FoliateBook | null;
  renderer: FoliateRenderer | null;
  isFixedLayout: boolean;
  lastLocation: FoliateRelocateDetail | null;
  open(book: File | string): Promise<void>;
  close(): void;
  init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>;
  goTo(target: string | number): Promise<unknown>;
  goToFraction(fraction: number): Promise<unknown>;
  prev(distance?: number): Promise<void>;
  next(distance?: number): Promise<void>;
}

declare global {
  namespace React {
    namespace JSX {
      interface IntrinsicElements {
        "foliate-view": React.DetailedHTMLProps<
          React.HTMLAttributes<FoliateViewElement>,
          FoliateViewElement
        >;
      }
    }
  }
}

