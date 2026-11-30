import { healthSchema, type Health } from "@challenge/shared";

export async function getHealth(baseUrl: string, fetchFn: typeof fetch = fetch): Promise<Health> {
  const response = await fetchFn(`${baseUrl}/health`);
  if (!response.ok) throw new Error(`GET /health failed: ${response.status}`);
  return healthSchema.parse(await response.json());
}
