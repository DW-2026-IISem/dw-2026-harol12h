import type { Application } from "express";
import multer from "multer";
import { checkRole, verifyToken } from "../../../../middlewares/auth.middleware";
import {
  ProductImageController,
  productImageUpload,
} from "./product-image.controller";

export class ProductImageRoutes {
  private readonly controller = new ProductImageController();

  routes(app: Application): void {
    app.get(
      "/api/productos/:id/imagenes",
      this.controller.listPublic.bind(this.controller),
    );
    app.get(
      "/api/productos/:id/imagenes/admin",
      verifyToken,
      checkRole(["ADMINISTRADOR"]),
      this.controller.listAdmin.bind(this.controller),
    );
    app.post(
      "/api/productos/:id/imagenes",
      verifyToken,
      checkRole(["ADMINISTRADOR"]),
      (req, res, next) => {
        productImageUpload.single("image")(req, res, (error) => {
          if (!error) {
            next();
            return;
          }
          if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
            res.status(413).json({ error: "La imagen supera el tamaño máximo de 5 MB." });
            return;
          }
          if (error instanceof multer.MulterError) {
            res.status(400).json({ error: "La solicitud multipart contiene datos no válidos." });
            return;
          }
          res.status(415).json({ error: "Formato de imagen no permitido." });
        });
      },
      this.controller.create.bind(this.controller),
    );
    app.patch(
      "/api/productos/:id/imagenes/:imageId/principal",
      verifyToken,
      checkRole(["ADMINISTRADOR"]),
      this.controller.setPrimary.bind(this.controller),
    );
    app.patch(
      "/api/productos/:id/imagenes/orden",
      verifyToken,
      checkRole(["ADMINISTRADOR"]),
      this.controller.updateOrder.bind(this.controller),
    );
    app.patch(
      "/api/productos/:id/imagenes/:imageId",
      verifyToken,
      checkRole(["ADMINISTRADOR"]),
      this.controller.updateAltText.bind(this.controller),
    );
    app.delete(
      "/api/productos/:id/imagenes/:imageId",
      verifyToken,
      checkRole(["ADMINISTRADOR"]),
      this.controller.remove.bind(this.controller),
    );
  }
}
