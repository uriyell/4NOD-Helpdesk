import express from "express";
import path from "node:path";
import morgan from "morgan";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { router as authRouter } from "./routes/auth.routes.js";
import { router as ticketsRouter } from "./routes/tickets.routes.js";
import { router as adminRouter } from "./routes/admin.routes.js";
import { router as apiRouter } from "./routes/api/index.js";
import { errorHandler, notFound } from "./middlewares/errors.js";
import { loadUser } from "./middlewares/auth.js";
import { viewHelpers } from "./viewHelpers.js";
import { isTest } from "./config.js";

export const app = express();

app.set("view engine", "ejs");
app.set("views", path.join(import.meta.dirname, "..", "views"));
app.disable("x-powered-by");

Object.assign(app.locals, viewHelpers);

app.use(helmet());

if (!isTest) app.use(morgan("dev"));

app.use(express.static(path.join(import.meta.dirname, "..", "public")));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(cookieParser());

app.use(loadUser);

app.use("/api", apiRouter);
app.use("/", authRouter);
app.use("/tickets", ticketsRouter);
app.use("/admin", adminRouter);

app.get("/", (req, res) => res.redirect(req.user ? "/tickets" : "/login"));

app.use(notFound);
app.use(errorHandler);
