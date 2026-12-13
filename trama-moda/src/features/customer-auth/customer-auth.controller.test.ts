import assert from "node:assert/strict";
import test from "node:test";
import { Request, Response } from "express";
import { AppError } from "../../shared/errors/app-error";
import { CustomerAuthController } from "./customer-auth.controller";
import { CustomerAuthService } from "./customer-auth.service";

function makeResponse() {
  let resolveResponse!: () => void;
  const completed = new Promise<void>((resolve) => {
    resolveResponse = resolve;
  });
  const result: { statusCode?: number; body?: unknown } = {};
  const response = {
    set: () => response,
    status: (statusCode: number) => {
      result.statusCode = statusCode;
      return response;
    },
    json: (body: unknown) => {
      result.body = body;
      resolveResponse();
      return response;
    },
  };
  return { response: response as unknown as Response, result, completed };
}

function controllerForRegister(register: () => Promise<{ message: string }>) {
  const service = { register } as unknown as NonNullable<
    ConstructorParameters<typeof CustomerAuthController>[0]
  >;
  return new CustomerAuthController(service);
}

function controllerForLogin(login: () => Promise<never>) {
  const service = { login } as unknown as NonNullable<
    ConstructorParameters<typeof CustomerAuthController>[0]
  >;
  return new CustomerAuthController(service);
}

function requestForRegister(): Request {
  return { body: {}, ip: "127.0.0.1" } as Request;
}

function requestForLogin(): Request {
  return {
    body: { email: "cliente@gmail.com", password: "frase de prueba segura" },
    ip: "127.0.0.1",
    headers: {},
  } as Request;
}

test("registration success returns the service response with HTTP 202", async () => {
  const controller = controllerForRegister(async () => ({ message: "Solicitud recibida." }));
  const response = makeResponse();

  controller.register(requestForRegister(), response.response);
  await response.completed;

  assert.equal(response.result.statusCode, 202);
  assert.deepEqual(response.result.body, { message: "Solicitud recibida." });
});

test("controlled service errors retain their HTTP status", async () => {
  const controller = controllerForRegister(async () => {
    throw new AppError(503, "El servicio de correo no está disponible.");
  });
  const response = makeResponse();

  controller.register(requestForRegister(), response.response);
  await response.completed;

  assert.equal(response.result.statusCode, 503);
  assert.deepEqual(response.result.body, { error: "El servicio de correo no está disponible." });
});

test("unexpected errors return generic HTTP 500 without logging raw details", async () => {
  const previousConsoleError = Object.getOwnPropertyDescriptor(console, "error");
  const logs: unknown[][] = [];
  Object.defineProperty(console, "error", {
    configurable: true,
    value: (...values: unknown[]) => logs.push(values),
  });
  const controller = controllerForRegister(async () => {
    throw Object.assign(new Error("secret connection string"), {
      code: "mysql://user:password@host",
    });
  });
  const response = makeResponse();

  try {
    controller.register(requestForRegister(), response.response);
    await response.completed;

    assert.equal(response.result.statusCode, 500);
    assert.deepEqual(response.result.body, { error: "No fue posible completar la solicitud." });
    assert.equal(JSON.stringify(logs).includes("secret connection string"), false);
    assert.equal(JSON.stringify(logs).includes("password"), false);
  } finally {
    if (previousConsoleError) Object.defineProperty(console, "error", previousConsoleError);
    else Reflect.deleteProperty(console, "error");
  }
});

test("customer login preserves the generic 401 response for invalid credentials", async () => {
  const controller = controllerForLogin(async () => {
    throw new AppError(401, "Credenciales no válidas o cuenta pendiente de verificación.");
  });
  const response = makeResponse();

  controller.login(requestForLogin(), response.response);
  await response.completed;

  assert.equal(response.result.statusCode, 401);
  assert.deepEqual(response.result.body, {
    error: "Credenciales no válidas o cuenta pendiente de verificación.",
  });
});
