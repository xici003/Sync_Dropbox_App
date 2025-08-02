import express from "express";
import {
  getContactDetails,
  install,
  oauthCallback,
} from "../controllers/hubspot.controller.js";
import { requireAuthWithRedirect } from "../middleware/requiredAuth.js";
import { isAuthenticated } from "../middleware/isAuthenticated.js";

const router = express.Router();

router.get("/install", requireAuthWithRedirect("/install"), install);
router.get(
  "/oauth-callback",
  requireAuthWithRedirect("/install"),
  oauthCallback
);
router.get("/contact/:contactId", isAuthenticated, getContactDetails);

export default router;
