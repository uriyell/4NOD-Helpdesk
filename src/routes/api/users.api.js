import { Router } from "express";
import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { parseIdParam } from "../../middlewares/params.js";
import { listUsersQuerySchema, roleSchema } from "../../schemas/user.schema.js";
import { deleteUser, listUsers, updateRole } from "../../services/users.service.js";

export const router = Router();

router.use(requireRole("ADMIN"));
router.param("id", parseIdParam);

router.get("/users", validate(listUsersQuerySchema, "query"), async (req, res) => {
  res.json(await listUsers(req.valid.query));
});

router.patch("/users/:id", validate(roleSchema), async (req, res) => {
  res.json(await updateRole(req.user, req.id, req.body.role));
});

router.delete("/users/:id", async (req, res) => {
  await deleteUser(req.user, req.id);
  res.sendStatus(204);
});
