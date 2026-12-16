export function validateChronicleSnapshot(
  body: unknown,
  sessionCode: string,
): string | null;

export function readChronicle(
  environment: { SESSION_PINS?: { get: (key: string) => Promise<string | null> } },
  sessionCode: string,
): Promise<unknown | null>;

/** Uses `environment.SESSION_PINS` (KV) when bound, otherwise an in-memory store. */
export function writeChronicle(
  environment: object,
  sessionCode: string,
  snapshot: unknown,
): Promise<void>;

export function isStorytellerClaim(request: Request): boolean;

export function handleChronicleRequest(
  request: Request,
  environment: unknown,
  auth: {
    hostOk: (request: Request) => boolean;
    storytellerOk?: (request: Request) => boolean | Promise<boolean>;
  },
): Promise<Response | null>;
