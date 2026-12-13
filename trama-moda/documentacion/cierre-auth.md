# Cierre de autenticacion y RBAC — TramaModa

Esta implementacion adapta ISS-09 a ISS-15 y el cierre de Fase II a las rutas y entidades de TramaModa. Conserva la identidad de autenticacion (`features/auth/users`) separada de los usuarios de negocio (`features/business/user`).

## Componentes

- `shared/auth`: hash y verificacion de contrasenas, JWT, normalizacion/comparacion de recursos y `Request.auth`.
- `features/auth/users`: cuentas de autenticacion y acceso al modelo Sequelize.
- `features/auth/roles`, `resources`, `role-users` y `resource-roles`: RBAC basado en concesiones activas de roles a cuentas y de recursos a roles.
- `features/auth/refresh-tokens`: refresh tokens opacos; solo se persiste SHA-256, cada refresh rota el token y la reutilizacion revoca la familia completa.
- `features/auth/session`: login, refresh, logout, perfil, permisos efectivos y sesiones.
- `middlewares/auth.middleware.ts`: `verifyToken` carga la identidad y exige una concesion RBAC para el metodo/ruta; `checkRole` conserva la matriz explicita de la aplicacion como segunda barrera en escrituras.

## Configuracion

Define en `.env`:

```env
JWT_SECRET=<secreto aleatorio de al menos 32 caracteres>
JWT_ACCESS_TTL=900
JWT_REFRESH_TTL_DAYS=30
```

El access token usa HS256, `issuer`, `audience`, `exp` y `jti`. El refresh token no es un JWT y nunca se devuelve desde consultas de sesiones. No incluyas valores reales en el repositorio.

## API de sesion

| Metodo y ruta | Proteccion | Funcion |
| --- | --- | --- |
| `POST /api/sesion/login` | Abierta | Valida credenciales y devuelve access + refresh |
| `POST /api/sesion/refresh` | Abierta | Rota refresh y emite un nuevo par de tokens |
| `POST /api/sesion/logout` | Abierta | Revoca el refresh enviado |
| `GET /api/sesion/me` | JWT | Devuelve el perfil actual |
| `GET /api/sesion/permissions` | JWT | Devuelve concesiones efectivas |
| `GET /api/sesion/sessions` | JWT | Lista sesiones sin hashes de tokens |
| `POST /api/sesion/sessions/revoke` | JWT | Revoca todas las sesiones de la cuenta |
| `GET /api/productos`, `/api/productos/:id` | Publica | Consulta del catalogo de productos |
| `GET /api/categorias`, `/api/categorias/:id` | Publica | Consulta del catalogo de categorias |
| `GET /api/colecciones`, `/api/colecciones/:id` | Publica | Consulta del catalogo de colecciones |
| `GET /api/variantes`, `/api/variantes/:id` | Publica | Consulta de tallas y variantes |
| `GET /api/sucursales`, `/api/sucursales/:id` | Publica | Consulta de sucursales |

Login, refresh y logout son abiertos intencionalmente; las operaciones de perfil requieren JWT. Las lecturas de catalogo indicadas son publicas; sus escrituras y las demas rutas de negocio/administracion requieren JWT y una concesion activa para el metodo y patron de ruta. Un token valido sin concesion responde `403`; credenciales/token ausentes, invalidos, expirados o cuenta inactiva responden `401`.

## Administracion RBAC

Las cuentas de autenticacion se administran bajo `/api/admin/accounts`; los roles bajo `/api/admin/roles`; los recursos bajo `/api/admin/resources`; las asignaciones cuenta-rol bajo `/api/admin/role-users`; y las concesiones rol-recurso bajo `/api/admin/resource-roles`. Todas esas rutas requieren el rol `ADMINISTRADOR` y la concesion registrada en el catalogo.

`PUT /api/admin/roles/:id/resources` recibe `{"resourceIds":[1,2]}` y reconcilia las concesiones: agrega/reactiva las indicadas y desactiva las omitidas. La asignacion `POST /api/admin/role-users` es idempotente y reactiva una asignacion previa. No se permite desactivar el ultimo administrador activo.

Al iniciar el servidor, el catalogo sincroniza las rutas y permisos de los roles activos con las rutas existentes. Para inicializar/recuperar el administrador en una base vacia, configura `ADMIN_USERNAME`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` y ejecuta `npm run init-admin`.

## Verificacion manual

1. Ejecuta `npm run build`.
2. Configura `AUTH_TEST_USERNAME`, `AUTH_TEST_EMAIL` y `AUTH_TEST_PASSWORD`; prepara esa cuenta de prueba con `npm run seed:auth-test`.
3. Arranca con `npm run dev` y abre `src/features/auth/http/session.http`.
4. Comprueba sin Authorization los GET publicos del catalogo; login abierto, `/me` y `/permissions` con JWT, rotacion refresh y logout. Reutilizar el refresh anterior debe responder `401` y revocar la familia.
5. La solicitud a `GET /api/usuarios` con `AUTH_TESTER` debe responder `403`; sin Authorization, una ruta protegida debe responder `401`. Una operacion con concesion activa debe responder `200` o `201`.
6. Revisa el contrato OpenAPI en `/api-docs`.

`npm run seed` recrea las tablas del esquema de ejemplo y no se debe ejecutar contra una base de datos con datos que se quieran conservar.

## Correo OTP de clientes en desarrollo

Con `NODE_ENV=development`, el proveedor por defecto es Mailpit; configura explícitamente estas variables en el entorno local:

```env
CUSTOMER_EMAIL_PROVIDER=mailpit
MAILPIT_HOST=127.0.0.1
MAILPIT_PORT=1025
MAILPIT_SECURE=false
MAILPIT_FROM_EMAIL="TramaModa <no-reply@tramamoda.local>"
```

Mailpit escucha SMTP en `1025` y ofrece su bandeja web en `8025`. Por seguridad, `MAILPIT_HOST` solo acepta `127.0.0.1`, `localhost` o `::1`. Si tienes Docker instalado, inícialo con:

```bash
docker run --rm --name tramamoda-mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Después, inicia el backend con `npm run dev`, abre la tienda en `http://localhost:4200`, registra una cuenta de prueba y consulta el OTP en `http://localhost:8025`. El backend entrega el mismo correo HTML y texto a Mailpit; no envía esos mensajes a destinatarios reales. Si Mailpit no está disponible, el envío falla y no se usa Resend como alternativa.

En producción, configura `CUSTOMER_EMAIL_PROVIDER=resend`, `RESEND_API_KEY` y `RESEND_FROM_EMAIL`. Si `NODE_ENV=production` y se selecciona Mailpit, el servidor no arranca. Cuando `CUSTOMER_EMAIL_PROVIDER` se omite, `NODE_ENV=development` selecciona Mailpit y `NODE_ENV=production` selecciona Resend; en otros entornos se exige seleccionar uno explícitamente. Un valor desconocido o una configuración incompleta produce un error explícito.

Si se vuelve a enviar el formulario de registro mientras la misma cuenta sigue pendiente, se actualiza su hash de contraseña con el último valor enviado y se invalida el OTP anterior. Una cuenta activa no puede cambiar su contraseña mediante el registro.
