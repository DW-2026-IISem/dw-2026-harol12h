"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductImageRoutes = void 0;
const multer_1 = __importDefault(require("multer"));
const auth_middleware_1 = require("../../../../middlewares/auth.middleware");
const product_image_controller_1 = require("./product-image.controller");
const MAX_CONCURRENT_IMAGE_UPLOADS = 2;
let activeImageUploads = 0;
class ProductImageRoutes {
    constructor() {
        this.controller = new product_image_controller_1.ProductImageController();
    }
    routes(app) {
        app.get("/api/productos/:id/imagenes", this.controller.listPublic.bind(this.controller));
        app.get("/api/productos/:id/imagenes/admin", auth_middleware_1.verifyToken, (0, auth_middleware_1.checkRole)(["ADMINISTRADOR"]), this.controller.listAdmin.bind(this.controller));
        app.post("/api/productos/:id/imagenes", auth_middleware_1.verifyToken, (0, auth_middleware_1.checkRole)(["ADMINISTRADOR"]), (req, res, next) => {
            if (activeImageUploads >= MAX_CONCURRENT_IMAGE_UPLOADS) {
                res
                    .status(503)
                    .json({
                    error: "El servicio de imágenes está ocupado. Intenta nuevamente.",
                });
                return;
            }
            activeImageUploads++;
            let released = false;
            const release = () => {
                if (released)
                    return;
                released = true;
                activeImageUploads--;
            };
            res.once("finish", release);
            res.once("close", release);
            next();
        }, (req, res, next) => {
            product_image_controller_1.productImageUpload.single("image")(req, res, (error) => {
                if (!error) {
                    next();
                    return;
                }
                if (error instanceof multer_1.default.MulterError &&
                    error.code === "LIMIT_FILE_SIZE") {
                    res
                        .status(413)
                        .json({ error: "La imagen supera el tamaño máximo de 20 MB." });
                    return;
                }
                if (error instanceof multer_1.default.MulterError) {
                    res
                        .status(400)
                        .json({
                        error: "La solicitud multipart contiene datos no válidos.",
                    });
                    return;
                }
                res.status(415).json({ error: "Formato de imagen no permitido." });
            });
        }, this.controller.create.bind(this.controller));
        app.patch("/api/productos/:id/imagenes/:imageId/principal", auth_middleware_1.verifyToken, (0, auth_middleware_1.checkRole)(["ADMINISTRADOR"]), this.controller.setPrimary.bind(this.controller));
        app.patch("/api/productos/:id/imagenes/orden", auth_middleware_1.verifyToken, (0, auth_middleware_1.checkRole)(["ADMINISTRADOR"]), this.controller.updateOrder.bind(this.controller));
        app.patch("/api/productos/:id/imagenes/:imageId", auth_middleware_1.verifyToken, (0, auth_middleware_1.checkRole)(["ADMINISTRADOR"]), this.controller.updateAltText.bind(this.controller));
        app.delete("/api/productos/:id/imagenes/:imageId", auth_middleware_1.verifyToken, (0, auth_middleware_1.checkRole)(["ADMINISTRADOR"]), this.controller.remove.bind(this.controller));
    }
}
exports.ProductImageRoutes = ProductImageRoutes;
//# sourceMappingURL=product-image.routes.js.map