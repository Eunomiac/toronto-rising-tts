declare const pinWorker: {
  fetch(request: Request, environment: unknown): Promise<Response>;
};

export default pinWorker;
