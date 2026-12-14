import { Router } from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";
import {
    handleCreateEndpoint,
    handleListEndpoints,
    handleGetEndpoint,
    handleUpdateEndpoint,
    handleToggleEndpoint,
    handleRotateSecret,
    handleDeleteEndpoint,
} from "../controllers/endpoint.controller.js";

const router = Router();

router.use(requireAuth);

router.post("/", handleCreateEndpoint);
router.get("/", handleListEndpoints);
router.get("/:id", handleGetEndpoint);
router.patch("/:id", handleUpdateEndpoint);
router.patch("/:id/toggle", handleToggleEndpoint);
router.post("/:id/rotate-secret", handleRotateSecret);
router.delete("/:id", handleDeleteEndpoint);

export default router;