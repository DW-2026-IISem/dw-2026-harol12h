import { Application, NextFunction, Request, Response, Router } from "express";
import { CustomerAuthController } from "./customer-auth.controller";

const router = Router();
const controller = new CustomerAuthController();

function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  const configuredOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:4200";
  const allowedOrigins = configuredOrigin.split(",").map((origin) => origin.trim());
  const requestOrigin = req.get("origin");
  if (!requestOrigin || !allowedOrigins.includes(requestOrigin)) {
    res.status(403).json({ error: "Origen no permitido." });
    return;
  }
  next();
}

router.post("/registro", requireSameOrigin, controller.register);
router.post("/verificar", requireSameOrigin, controller.verify);
router.post("/reenviar", requireSameOrigin, controller.resend);
router.post("/login", requireSameOrigin, controller.login);
router.post("/refresh", requireSameOrigin, controller.refresh);
router.post("/logout", requireSameOrigin, controller.logout);
router.get("/me", controller.profile);

export class CustomerAuthRoutes {
  public routes(app: Application): void {
    app.use("/api/cuenta-cliente", router);
  }
}
