import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import workspacesRouter from "./workspaces";
import driversRouter from "./drivers";
import loadsRouter from "./loads";
import routesRouter from "./routes";
import reloadsRouter from "./reloads";
import documentsRouter from "./documents";
import packetsRouter from "./packets";
import aiRouter from "./ai";
import revenueRouter from "./revenue";
import complianceRouter from "./compliance";
import dashboardRouter from "./dashboard";
import recommendationsRouter from "./recommendations";
import profitPlannerRouter from "./profit-planner";
import negotiationsRouter from "./negotiations";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(workspacesRouter);
router.use(driversRouter);
router.use(loadsRouter);
router.use(routesRouter);
router.use(reloadsRouter);
router.use(documentsRouter);
router.use(packetsRouter);
router.use(aiRouter);
router.use(revenueRouter);
router.use(complianceRouter);
router.use(dashboardRouter);
router.use(recommendationsRouter);
router.use(profitPlannerRouter);
router.use(negotiationsRouter);

export default router;
