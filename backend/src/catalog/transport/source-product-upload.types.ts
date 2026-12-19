export type SourceProductRequest = {
  requestId?: string;
  body: unknown;
  file?: { buffer: Buffer };
  is(type: string): string | false | null;
};
