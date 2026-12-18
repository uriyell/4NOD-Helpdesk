import { Router } from "express";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { parseForm, validate } from "../middlewares/validate.js";
import { parseIdParam } from "../middlewares/params.js";
import { listUsersQuerySchema, roleSchema } from "../schemas/user.schema.js";
import { deleteUser, listUsers, updateRole } from "../services/users.service.js";
import { HttpError } from "../HttpError.js";

export const router = Router();

router.use(requireAuth, requireRole("ADMIN"));
router.param("id", parseIdParam);

router.get("/", (req, res) => res.redirect("/admin/users"));

router.get("/users", validate(listUsersQuerySchema, "query"), async (req, res) => {
  const filters = req.valid.query;
  res.render("admin/users", { ...(await listUsers(filters)), filters });
});

router.post("/users/:id/role", async (req, res) => {
  const { data, errors } = parseForm(roleSchema, req.body);
  if (errors) throw new HttpError(400, "Rôle invalide");

  await updateRole(req.user, req.id, data.role);
  res.redirect("/admin/users");
});

router.post("/users/:id/delete", async (req, res) => {
  await deleteUser(req.user, req.id);
  res.redirect("/admin/users");
});
