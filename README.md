# Team Task Tracker API

REST API for the SDE II Team Task Tracker take-home assignment. It uses Node.js, Express, Prisma, Postgres, Redis, JWT auth, and Docker Compose.

## Setup

```bash
cp .env.example .env
docker compose up --build
```

The API will be available at `http://localhost:4000`.

Health check:

```bash
curl http://localhost:4000/health
```

The Docker app waits for healthy Postgres and Redis containers, generates the Prisma client during image build, and runs `prisma migrate deploy` when the app container starts.

## Core Features

- Auth endpoints: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`
- JWT access tokens and refresh token rotation with revoked refresh tokens
- Roles: `ADMIN`, `MANAGER`, `MEMBER`
- RBAC middleware:
  - `ADMIN`: manage users, projects, and tasks inside the organization
  - `MANAGER`: manage projects and tasks inside the organization
  - `MEMBER`: view assigned tasks and update only assigned task status
- Task CRUD with pagination and filters: `page`, `limit`, `status`, `priority`, `assignee`
- Server-side status transitions: `TODO -> IN_PROGRESS -> IN_REVIEW -> DONE`; `BLOCKED` is reachable from active states
- Consistent error format:

```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "dueDate must be a future date"
}
```

## Architecture

The API follows an MVC-style structure:

- Models: Prisma schema and generated Prisma client (`prisma/schema.prisma`, `src/prismaClient.js`)
- Views: JSON HTTP responses because this is a backend-only REST API
- Controllers: request validation and request handling in `src/controllers`
- Routes: endpoint definitions only in `src/routes`
- Middleware: authentication, RBAC, and error handling in `src/middleware` and `src/utils/errors.js`

Routes stay thin. For example, `src/routes/tasks.js` only applies middleware and maps endpoints to task controller functions. Business request handling lives in `src/controllers/taskController.js`.

## RBAC Notes

Role checks are enforced through middleware in `src/middleware/rbac.js`. Controller logic still validates resource ownership and organization boundaries where the database lookup is resource-specific, such as ensuring a task assignee or project belongs to the authenticated user's organization.

## Database

Main entities:

- `Organization` has many `User` and `Project`
- `User` belongs to one organization and has a role
- `Project` belongs to one organization and has many tasks
- `Task` can belong to a project and can be assigned to a user
- `RefreshToken` belongs to a user and supports token rotation/revocation

Indexes:

- `Task.status`
- `Task.assigneeId`
- `Task.dueDate`
- `User.organizationId`
- `Project.organizationId`
- `RefreshToken.userId`

Design decision: task list queries commonly filter by `status`, `assignee`, and sort by `dueDate`, so those fields are indexed. Tasks reference both `assigneeId` and `projectId` to support member-focused task lists and project-based organization scoping.

## Caching

Redis caches task lists per assignee with keys like:

```text
tasks:assignee:{assigneeId}:page:{page}:limit:{limit}:status:{status}:priority:{priority}
```

Cached task lists use a 60 second TTL. Cache invalidation deletes matching per-assignee keys when tasks are created, updated, deleted, or when status changes.

## API Spec

- OpenAPI: `openapi.json`
- Postman collection: `postman_collection.json`

## Tests

```bash
npm ci
npm test
```

Covered flows:

- Auth register/login validation behavior
- Malformed JSON error handling
- Task status transition allowed and rejected cases

## What I Would Improve

- Add a direct `organizationId` column to `Task` to make organization scoping simpler and stricter for unassigned tasks.
- Add integration tests that run against disposable Postgres and Redis containers.
- Add endpoints for inviting users instead of self-registration creating a new organization every time.
- Add analytics endpoint for overdue task count and average completion time.
