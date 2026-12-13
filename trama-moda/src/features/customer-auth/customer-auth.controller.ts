import { Request, Response } from "express";
import { AppError } from "../../shared/errors/app-error";
import { CustomerAuthService } from "./customer-auth.service";

const COOKIE_NAME = "tramamoda_customer_session";
const COOKIE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

type CustomerAuthOperations = Pick<
  CustomerAuthService,
  "register" | "verifyEmail" | "resendCode" | "login" | "refresh" | "logout" | "profile"
>;

function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax" as const,
    path: "/api/cuenta-cliente",
    maxAge: COOKIE_MAX_AGE,
  };
}

function sessionToken(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name === COOKIE_NAME) return valueParts.join("=") || null;
  }
  return null;
}

export class CustomerAuthController {
  constructor(
    private readonly authService: CustomerAuthOperations = new CustomerAuthService(),
  ) {}

  register = (req: Request, res: Response): void => {
    void this.respond(res, "register", async () => {
      const result = await this.authService.register({
        ...req.body,
        ip: req.ip,
      });
      res.status(202).json(result);
    });
  };

  verify = (req: Request, res: Response): void => {
    void this.respond(res, "verify", async () => {
      res.status(200).json(await this.authService.verifyEmail({ ...req.body, ip: req.ip }));
    });
  };

  resend = (req: Request, res: Response): void => {
    void this.respond(res, "resend", async () => {
      res.status(202).json(await this.authService.resendCode({ ...req.body, ip: req.ip }));
    });
  };

  login = (req: Request, res: Response): void => {
    void this.respond(res, "login", async () => {
      const result = await this.authService.login({ ...req.body, ip: req.ip });
      res.cookie(COOKIE_NAME, result.sessionToken, sessionCookieOptions());
      res.status(200).json({ profile: result.profile, expiresAt: result.expiresAt });
    });
  };

  refresh = (req: Request, res: Response): void => {
    void this.respond(res, "refresh", async () => {
      const result = await this.authService.refresh(sessionToken(req));
      res.cookie(COOKIE_NAME, result.sessionToken, sessionCookieOptions());
      res.status(200).json({ expiresAt: result.expiresAt });
    });
  };

  logout = (req: Request, res: Response): void => {
    void this.respond(res, "logout", async () => {
      await this.authService.logout(sessionToken(req));
      res.clearCookie(COOKIE_NAME, sessionCookieOptions());
      res.status(200).json({ message: "Sesión cerrada." });
    });
  };

  profile = (req: Request, res: Response): void => {
    void this.respond(res, "profile", async () => {
      res.status(200).json({ profile: await this.authService.profile(sessionToken(req)) });
    });
  };

  private async respond(
    res: Response,
    phase: string,
    work: () => Promise<void>,
  ): Promise<void> {
    res.set("Cache-Control", "no-store");
    try {
      await work();
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      const details =
        typeof error === "object" && error !== null
          ? (error as { name?: unknown; code?: unknown; original?: { code?: unknown } })
          : {};
      const rawErrorCode =
        typeof details.code === "string"
          ? details.code
          : typeof details.original?.code === "string"
            ? details.original.code
            : undefined;
      const errorCode =
        rawErrorCode && /^[A-Za-z0-9_-]{1,48}$/.test(rawErrorCode)
          ? rawErrorCode
          : undefined;
      console.error("[customer-auth] request failed", {
        phase,
        errorType: error instanceof Error ? error.name : "UnknownError",
        ...(errorCode ? { errorCode } : {}),
      });
      res.status(500).json({ error: "No fue posible completar la solicitud." });
    }
  }
}
