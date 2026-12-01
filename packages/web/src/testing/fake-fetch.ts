/** One answer of the fake API: a status and a JSON body (omitted for 204). */
export interface Reply {
  status?: number;
  body?: unknown;
}

export type Handler = Reply | ((request: { url: URL; body: unknown }) => Reply);

/**
 * A `fetch` that answers from `"METHOD /path"` handlers. A route with no handler fails the test, so
 * the app can only call what the test expects. Calls are recorded for assertions.
 */
export function fakeFetch(routes: Record<string, Handler>) {
  const calls: string[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    calls.push(key);
    const handler = routes[key];
    if (handler === undefined) return Promise.reject(new Error(`unexpected request: ${key}`));
    const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    const reply = typeof handler === "function" ? handler({ url, body }) : handler;
    const status = reply.status ?? 200;
    return Promise.resolve(
      status === 204 || reply.body === undefined
        ? new Response(null, { status })
        : Response.json(reply.body, { status }),
    );
  };
  return { fetchFn, calls };
}
