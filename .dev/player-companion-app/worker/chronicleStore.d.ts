export function validateChronicleSnapshot(
  body: unknown,
  sessionCode: string,
): string | null;

export function readChronicle(
  environment: { SESSION_PINS?: { get: (key: string) => Promise<string | null> } },
  sessionCode: string,
): Promise<unknown | null>;

export function writeChronicle(
  environment: { SESSION_PINS?: { put: (key: string, value: string) => Promise<void> } },
  sessionCode: string,
  snapshot: unknown,
): Promise<void>;

export function handleChronicleRequest(
  request: Request,
  environment: unknown,
  auth: {
    hostOk: (request: Request) => boolean;
    storytellerOk?: (request: Request) => boolean | Promise<boolean>;
  },
): Promise<Response | null>;
