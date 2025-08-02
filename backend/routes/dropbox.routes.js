import express from "express";
import { isAuthenticated } from "../middleware/isAuthenticated.js";
import {
  addPeopleToSharedFile,
  connectDropbox,
  createFolder,
  deleteFile,
  dropboxCallback,
  getFilePreview,
  listFolder,
  renameFile,
  shareLink,
  uploadFile,
} from "../controllers/dropbox.controller.js";

const router = express.Router();

router.get("/auth", isAuthenticated, connectDropbox);
router.get("/auth/callback", isAuthenticated, dropboxCallback);

router.post("/list-folder", isAuthenticated, listFolder);
router.post("/create-folder", isAuthenticated, createFolder);
router.post("/upload-file", isAuthenticated, uploadFile);
router.post("/delete-file", isAuthenticated, deleteFile);
router.post("/rename-file", isAuthenticated, renameFile);
router.post("/get-preview", isAuthenticated, getFilePreview);
router.post("/share-link", isAuthenticated, shareLink);
router.post(
  "/add-people-to-shared-file",
  isAuthenticated,
  addPeopleToSharedFile
);
export default router;
