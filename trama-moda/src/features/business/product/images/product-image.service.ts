import { Op, Transaction } from "sequelize";
import { sequelize } from "../../../../database/db";
import { Product } from "../product.model";
import { ProductImage } from "../product-image.model";
import { CloudinaryService } from "./cloudinary.service";
import { MAX_PRODUCT_IMAGES } from "./product-image.validation";

export class ProductImageService {
  private readonly cloudinary = new CloudinaryService();

  isCloudinaryConfigured(): boolean {
    return this.cloudinary.getConfigStatus().configured;
  }

  async listPublic(productId: number): Promise<ProductImage[]> {
    const product = await Product.findOne({
      where: { id: productId, status: "active" },
    });
    if (!product) return [];
    return ProductImage.findAll({
      where: { product_id: productId },
      order: [
        ["is_primary", "DESC"],
        ["sort_order", "ASC"],
        ["id", "ASC"],
      ],
    });
  }

  async listAdmin(productId: number): Promise<ProductImage[]> {
    return ProductImage.findAll({
      where: { product_id: productId },
      order: [
        ["is_primary", "DESC"],
        ["sort_order", "ASC"],
        ["id", "ASC"],
      ],
    });
  }

  async assertProduct(productId: number): Promise<Product> {
    const product = await Product.findByPk(productId);
    if (!product) throw new Error("PRODUCT_NOT_FOUND");
    return product;
  }

  async count(productId: number): Promise<number> {
    return ProductImage.count({ where: { product_id: productId } });
  }

  async create(
    productId: number,
    buffer: Buffer,
    altText: string | null,
  ): Promise<ProductImage> {
    await this.assertProduct(productId);
    const count = await ProductImage.count({
      where: { product_id: productId },
    });
    if (count >= MAX_PRODUCT_IMAGES) throw new Error("IMAGE_LIMIT_REACHED");

    const uploaded = await this.cloudinary.uploadBuffer(buffer);
    if (!uploaded.secure_url?.startsWith("https://") || !uploaded.public_id) {
      if (uploaded.public_id) {
        await this.cloudinary.destroy(uploaded.public_id).catch(() => {
          console.error("[product-image] Cloudinary compensation failed", {
            phase: "cloudinary-compensation",
            errorName: "CleanupError",
          });
        });
      }
      throw new Error("CLOUDINARY_UNAVAILABLE");
    }

    try {
      const isPrimary = count === 0;
      return await ProductImage.create({
        product_id: productId,
        cloudinary_public_id: uploaded.public_id,
        secure_url: uploaded.secure_url,
        alt_text: altText,
        sort_order: count,
        is_primary: isPrimary,
      });
    } catch (error) {
      console.error("[product-image] database persistence failed", {
        phase: "mysql-persist",
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      await this.cloudinary
        .destroy(uploaded.public_id)
        .catch((cleanupError: unknown) => {
          console.error("[product-image] Cloudinary compensation failed", {
            phase: "cloudinary-compensation",
            errorName:
              cleanupError instanceof Error
                ? cleanupError.name
                : "UnknownError",
          });
        });
      throw error;
    }
  }

  async setPrimary(
    productId: number,
    imageId: number,
  ): Promise<ProductImage[]> {
    return sequelize.transaction(async (transaction: Transaction) => {
      const image = await ProductImage.findOne({
        where: { id: imageId, product_id: productId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!image) throw new Error("IMAGE_NOT_FOUND");

      await ProductImage.update(
        { is_primary: false },
        {
          where: { product_id: productId, id: { [Op.ne]: imageId } },
          transaction,
        },
      );
      await image.update({ is_primary: true }, { transaction });
      return this.listAdmin(productId);
    });
  }

  async updateOrder(
    productId: number,
    order: number[],
  ): Promise<ProductImage[]> {
    if (!order.length) throw new Error("INVALID_IMAGE_ORDER");
    if (new Set(order).size !== order.length)
      throw new Error("INVALID_IMAGE_ORDER");

    return sequelize.transaction(async (transaction: Transaction) => {
      const images = await ProductImage.findAll({
        where: { product_id: productId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const ids = new Set(images.map((image) => image.id));
      if (order.length !== ids.size || order.some((id) => !ids.has(id))) {
        throw new Error("INVALID_IMAGE_ORDER");
      }
      for (let index = 0; index < order.length; index++) {
        await ProductImage.update(
          { sort_order: index },
          { where: { id: order[index], product_id: productId }, transaction },
        );
      }
      return this.listAdmin(productId);
    });
  }

  async updateAltText(
    productId: number,
    imageId: number,
    altText: string | null,
  ): Promise<ProductImage> {
    const image = await ProductImage.findOne({
      where: { id: imageId, product_id: productId },
    });
    if (!image) throw new Error("IMAGE_NOT_FOUND");
    await image.update({ alt_text: altText });
    return image;
  }

  async remove(productId: number, imageId: number): Promise<void> {
    const image = await ProductImage.findOne({
      where: { id: imageId, product_id: productId },
    });
    if (!image) throw new Error("IMAGE_NOT_FOUND");
    await sequelize.transaction(async (transaction: Transaction) => {
      await image.destroy({ transaction });
      if (image.is_primary) {
        const replacement = await ProductImage.findOne({
          where: { product_id: productId },
          order: [
            ["sort_order", "ASC"],
            ["id", "ASC"],
          ],
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (replacement)
          await replacement.update({ is_primary: true }, { transaction });
      }
      await this.cloudinary.destroy(image.cloudinary_public_id);
    });
  }
}
