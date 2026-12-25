import { z } from "zod";
import { RuleError } from "./errors";

const statusByCode: Record<string, number> = {
  UNAUTHENTICATED: 401,
  PROFILE_REQUIRED: 403,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  INVALID_INPUT: 400,
  UNKNOWN_CITY: 400,
  UNKNOWN_DIET: 400,
};

export const errorBody = (error: RuleError) => ({
  error: { code: error.code, message: error.message, ...error.details },
});

export function route<Context>(handler: (request: Request, context: Context) => Promise<unknown>) {
  return async (request: Request, context: Context): Promise<Response> => {
    try {
      const result = await handler(request, context);
      return result instanceof Response ? result : Response.json(result);
    } catch (error) {
      if (error instanceof RuleError) {
        return Response.json(errorBody(error), { status: statusByCode[error.code] ?? 409 });
      }
      console.error(error);
      return Response.json({ error: { code: "INTERNAL", message: "Something went wrong." } }, { status: 500 });
    }
  };
}

export async function readBody<Schema extends z.ZodType>(request: Request, schema: Schema): Promise<z.output<Schema>> {
  const parsed = schema.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) throw new RuleError("INVALID_INPUT", z.prettifyError(parsed.error));
  return parsed.data;
}

export const clientIp = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
