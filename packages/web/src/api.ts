import {
  blockSchema,
  loginResponseSchema,
  notificationSchema,
  sessionSchema,
  slotSchema,
  studentEnrollmentSchema,
  userSchema,
  type Block,
  type Notification,
  type PublishBlockRequest,
  type Session,
  type Slot,
  type StudentEnrollment,
  type User,
} from "@challenge/shared";

/** A non-2xx answer. `code` is the API's `error` field (`SlotTaken`, ...), null when it sent none. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null) {
    super(`API answered ${status}${code === null ? "" : ` ${code}`}`);
    this.status = status;
    this.code = code;
  }
}

export interface ApiOptions {
  baseUrl: string;
  fetchFn?: typeof fetch;
  getToken: () => string | null;
  /** Called on any 401, so the app can return to the picker. */
  onUnauthorized: () => void;
}

type Contract<T> = { parse(input: unknown): T };

/** Every call the web app makes. Responses are parsed with the shared contracts. */
export function createApi({ baseUrl, fetchFn = fetch, getToken, onUnauthorized }: ApiOptions) {
  async function send(method: string, path: string, body?: unknown): Promise<unknown> {
    const token = getToken();
    const response = await fetchFn(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(token === null ? {} : { authorization: `Bearer ${token}` }),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    const json: unknown = text === "" ? null : JSON.parse(text);
    if (!response.ok) {
      if (response.status === 401) onUnauthorized();
      const code = (json as { error?: unknown } | null)?.error;
      throw new ApiError(response.status, typeof code === "string" ? code : null);
    }
    return json;
  }

  const get = <T>(schema: Contract<T>, path: string) =>
    send("GET", path).then((json) => schema.parse(json));
  const post = <T>(schema: Contract<T>, path: string, body?: unknown) =>
    send("POST", path, body).then((json) => schema.parse(json));

  return {
    users: (): Promise<User[]> => get(userSchema.array(), "/users"),
    login: (userId: string) => post(loginResponseSchema, "/login", { userId }),
    me: (): Promise<User> => get(userSchema, "/me"),

    slots: (coachId: string, week: string): Promise<Slot[]> =>
      get(slotSchema.array(), `/coaches/${coachId}/slots?week=${week}`),
    book: (blockId: string): Promise<Session> => post(sessionSchema, "/sessions", { blockId }),
    hold: async (blockId: string): Promise<void> => {
      await send("POST", "/holds", { blockId });
    },
    release: async (): Promise<void> => {
      await send("DELETE", "/holds");
    },
    sessions: (): Promise<Session[]> => get(sessionSchema.array(), "/sessions"),
    cancel: (sessionId: string): Promise<Session> =>
      post(sessionSchema, `/sessions/${sessionId}/cancel`),

    blocks: (): Promise<Block[]> => get(blockSchema.array(), "/blocks"),
    publish: (request: PublishBlockRequest): Promise<Block> =>
      post(blockSchema, "/blocks", request),
    removeBlock: async (blockId: string): Promise<void> => {
      await send("DELETE", `/blocks/${blockId}`);
    },

    notifications: (): Promise<Notification[]> => get(notificationSchema.array(), "/notifications"),
    markRead: (id: string): Promise<Notification> =>
      post(notificationSchema, `/notifications/${id}/read`),

    ownEnrollment: (): Promise<StudentEnrollment> =>
      get(studentEnrollmentSchema, "/enrollment/students/me"),
    students: (): Promise<StudentEnrollment[]> =>
      get(studentEnrollmentSchema.array(), "/enrollment/students"),
    suspend: (studentId: string): Promise<StudentEnrollment> =>
      post(studentEnrollmentSchema, `/enrollment/students/${studentId}/suspend`),
    reactivate: (studentId: string): Promise<StudentEnrollment> =>
      post(studentEnrollmentSchema, `/enrollment/students/${studentId}/reactivate`),
  };
}

export type Api = ReturnType<typeof createApi>;
